import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  EmailAuthProvider,
  getAuth,
  initializeAuth,
  inMemoryPersistence,
  signInWithEmailAndPassword,
  linkWithCredential,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  linkWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  User as FirebaseUser,
} from 'firebase/auth';
import { auth, googleProvider } from '../config/firebase';

export interface AccountPasswordInfo {
  hasPassword: boolean;
  /** Compte créé avec e-mail + mot de passe (la méthode d'origine est le mot de passe). */
  createdWithPassword: boolean;
  hasEmail: boolean;
  email: string;
  isPhoneAccount: boolean;
  hasGoogle: boolean;
}

/** Lit comment le compte a été créé et ce qu'il possède déjà (Google, téléphone, mot de passe). */
export function getAccountPasswordInfo(u: FirebaseUser | null | undefined): AccountPasswordInfo {
  const providers = (u?.providerData || []).map((p) => p?.providerId || '');
  return {
    hasPassword: providers.includes('password'),
    createdWithPassword: providers[0] === 'password',
    hasEmail: Boolean(u?.email),
    email: u?.email || '',
    isPhoneAccount: providers.includes('phone'),
    hasGoogle: providers.includes('google.com'),
  };
}

export function translatePasswordError(err: any): string {
  const code = err?.code || '';
  if (code === 'auth/weak-password') return 'Le mot de passe doit comporter au moins 8 caractères.';
  if (code === 'auth/invalid-email') return "Format d'adresse e-mail invalide.";
  if (code === 'auth/email-already-in-use' || code === 'auth/credential-already-in-use') return 'Cette adresse e-mail est déjà utilisée par un autre compte.';
  if (code === 'auth/provider-already-linked') return 'Ce compte a déjà un mot de passe.';
  if (code === 'auth/requires-recent-login') return 'Par sécurité, déconnecte-toi puis reconnecte-toi avant de réessayer.';
  if (code === 'auth/wrong-password' || code === 'auth/invalid-credential' || code === 'auth/invalid-login-credentials') return 'Mot de passe incorrect.';
  if (code === 'auth/too-many-requests') return 'Trop de tentatives. Patiente quelques minutes ou utilise « Mot de passe oublié ».';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return 'Confirmation annulée.';
  return err?.message || 'Une erreur est survenue. Réessaie.';
}

/** Ajoute un mot de passe au compte connecté (Google, Apple ou téléphone). */
export async function addPasswordToCurrentAccount(emailInput: string, password: string): Promise<{ verificationSent: boolean }> {
  const u = auth?.currentUser;
  if (!u) throw new Error('Tu dois être connecté.');
  const info = getAccountPasswordInfo(u);
  if (info.hasPassword) throw new Error('Ce compte a déjà un mot de passe.');
  if (!password || password.length < 8) throw new Error('Le mot de passe doit comporter au moins 8 caractères.');
  const email = (info.email || emailInput || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Format d'adresse e-mail invalide.");
  const credential = EmailAuthProvider.credential(email, password);
  try {
    await linkWithCredential(u, credential);
  } catch (err: any) {
    // Opération sensible : Firebase peut demander une connexion récente. Pour Google, on la redemande ici.
    if (err?.code === 'auth/requires-recent-login' && info.hasGoogle) {
      await reauthenticateWithPopup(u, googleProvider);
      await linkWithCredential(u, credential);
    } else {
      throw err;
    }
  }
  let verificationSent = false;
  if (!u.emailVerified) {
    try {
      auth.languageCode = 'fr';
      await sendEmailVerification(u);
      verificationSent = true;
    } catch { /* sans gravité : le renvoi reste possible depuis l'app */ }
  }
  try { await u.reload(); } catch { /* sans gravité */ }
  // Le serveur enregistre que ce mot de passe vient d'être confirmé pour la session en cours (sinon la session serait refusée).
  try { await confirmPasswordStepOnServer(password); } catch { /* sans gravité : l'étape sera redemandée */ }
  return { verificationSent };
}

/** Vérifie le mot de passe du compte connecté, sans changer la session. */
export async function verifyOwnPassword(password: string): Promise<void> {
  const u = auth?.currentUser;
  if (!u || !u.email) throw new Error('Compte introuvable.');
  await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, password));
  // Renouvelle le jeton : il porte maintenant « connecté avec mot de passe » (utile au contrôle serveur).
  try { await u.getIdToken(true); } catch { /* sans gravité */ }
}

/** Envoie l'e-mail de réinitialisation du mot de passe à l'adresse du compte connecté. */
export async function sendOwnPasswordReset(): Promise<void> {
  const u = auth?.currentUser;
  if (!u || !u.email) throw new Error('Compte introuvable.');
  auth.languageCode = 'fr';
  await sendPasswordResetEmail(auth, u.email, { url: 'https://afrisos.online', handleCodeInApp: false });
}

export const PW_STEP_OK_KEY = 'afrisos_pw_step_ok';

/** Mémorise (sur cet appareil) que le mot de passe a été confirmé pour la session Google en cours. */
export async function markPasswordStepOk(u: FirebaseUser | null | undefined): Promise<void> {
  try {
    if (!u) return;
    const r = await u.getIdTokenResult();
    localStorage.setItem(PW_STEP_OK_KEY, `${u.uid}:${r.claims?.auth_time}`);
  } catch { /* sans gravité */ }
}

/** Le SERVEUR vérifie le mot de passe auprès de Firebase pour la session Google en cours. */
export async function confirmPasswordStepOnServer(password: string): Promise<void> {
  const u = auth?.currentUser;
  if (!u) throw new Error('Tu dois être connecté.');
  const token = await u.getIdToken();
  // Preuve : connexion e-mail + mot de passe faite par l'app sur une session à part (la session Google n'est pas touchée).
  let proofToken = '';
  if (u.email) {
    try {
      const NAME = 'pw-proof';
      const proofApp = getApps().some((a) => a.name === NAME) ? getApp(NAME) : initializeApp(auth.app.options, NAME);
      let proofAuth;
      try { proofAuth = initializeAuth(proofApp, { persistence: inMemoryPersistence }); } catch { proofAuth = getAuth(proofApp); }
      const cred = await signInWithEmailAndPassword(proofAuth, u.email, password);
      proofToken = await cred.user.getIdToken();
      try { await proofAuth.signOut(); } catch { /* sans gravité */ }
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential' || code === 'auth/invalid-login-credentials' || code === 'auth/user-not-found') {
        throw Object.assign(new Error('Mot de passe incorrect.'), { code: 'auth/wrong-password' });
      }
      if (code === 'auth/too-many-requests') throw Object.assign(new Error('Trop de tentatives.'), { code: 'auth/too-many-requests' });
      // autre souci technique : on laisse le serveur essayer lui-même
    }
  }
  const res = await fetch('/api/auth/password-step', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(proofToken ? { proofToken } : { password }),
  });
  if (res.ok) {
    await markPasswordStepOk(u);
    return;
  }
  const data = await res.json().catch(() => null);
  if (res.status === 403) throw Object.assign(new Error('Mot de passe incorrect.'), { code: 'auth/wrong-password' });
  if (res.status === 429) throw Object.assign(new Error(data?.error || 'Trop de tentatives.'), { code: 'auth/too-many-requests' });
  throw new Error(data?.error || 'Vérification impossible, réessaie.');
}

/** Lie un compte Google (Gmail) au compte connecté, pour pouvoir se connecter aussi avec Google. */
export async function linkGoogleToCurrentAccount(): Promise<void> {
  const u = auth?.currentUser;
  if (!u) throw new Error('Tu dois être connecté.');
  if (getAccountPasswordInfo(u).hasGoogle) throw new Error('Un compte Google est déjà lié.');
  await linkWithPopup(u, googleProvider);
  try { await u.reload(); } catch { /* sans gravité */ }
}

export interface PasswordPrefs { hasPassword: boolean; google: boolean; phone: boolean; pending: boolean }

/** Lit (côté serveur) où le mot de passe est demandé pour ce compte, et si la session en cours doit encore le confirmer. */
export async function fetchPasswordPrefs(): Promise<PasswordPrefs> {
  const u = auth?.currentUser;
  if (!u) throw new Error('Tu dois être connecté.');
  const token = await u.getIdToken();
  const res = await fetch('/api/auth/password-prefs', { headers: { Authorization: `Bearer ${token}` } });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) throw new Error(data?.error || 'Lecture impossible.');
  return { hasPassword: Boolean(data.hasPassword), google: data.google !== false, phone: data.phone === true, pending: Boolean(data.pending) };
}

/** Change le choix (le serveur exige le mot de passe pour désactiver une sécurité). */
export async function savePasswordPrefs(patch: { google?: boolean; phone?: boolean }, password?: string): Promise<{ google: boolean; phone: boolean }> {
  const u = auth?.currentUser;
  if (!u) throw new Error('Tu dois être connecté.');
  const token = await u.getIdToken();
  const res = await fetch('/api/auth/password-prefs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ ...patch, ...(password ? { password } : {}) }),
  });
  const data = await res.json().catch(() => null);
  if (res.ok && data?.success) return { google: data.google !== false, phone: data.phone === true };
  if (res.status === 403) throw Object.assign(new Error('Mot de passe incorrect.'), { code: 'auth/wrong-password' });
  throw new Error(data?.error || 'Changement impossible, réessaie.');
}
