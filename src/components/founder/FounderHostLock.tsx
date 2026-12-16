import React, { useEffect, useState } from 'react';
import { FounderSecurityService } from '../../services/founderSecurityService';
import type { ConfirmationResult } from 'firebase/auth';
import { useAuth } from '../../context/AuthContext';

type Mode = 'menu' | 'email' | 'phone';

/**
 * Seul écran visible sur l'adresse Fondateur quand le compte n'est pas (encore) le Fondateur : jamais l'application des utilisateurs.
 * Les 4 modes de connexion y sont toujours visibles pour le Fondateur (Google, e-mail, téléphone, Apple « bientôt »),
 * même s'ils ne sont pas encore activés pour les utilisateurs.
 */
export const FounderHostLock: React.FC<{ signedIn: boolean; onSignIn: () => Promise<void> | void; onSignOut: () => void }> = ({ signedIn, onSignIn, onSignOut }) => {
  const { signInWithEmail, sendPhoneOtp, confirmPhoneOtp } = useAuth();
  // Tant qu'on est sur cet écran (non connecté ou déconnecté), le code personnel sera redemandé à la prochaine connexion.
  useEffect(() => { FounderSecurityService.setSession2FAAuthenticated(false); }, []);
  const [mode, setMode] = useState<Mode>('menu');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setErr('');
    try { await fn(); } catch (e: any) { setErr(e?.message || 'Connexion impossible.'); } finally { setBusy(false); }
  };

  const field: React.CSSProperties = { width: '100%', minHeight: 48, borderRadius: 12, padding: '0 14px', fontSize: 16, background: '#14110A', color: '#ffffff', border: '1px solid #D4AF37', marginTop: 10 };
  const gold: React.CSSProperties = { marginTop: 12, minHeight: 48, width: '100%', borderRadius: 14, background: '#D4AF37', color: '#000000', fontSize: 15, fontWeight: 800 };
  const grey: React.CSSProperties = { marginTop: 10, minHeight: 48, width: '100%', borderRadius: 14, background: '#1f2937', color: '#ffffff', fontSize: 15, fontWeight: 700, border: '1px solid #374151' };

  return (
    <div data-testid="founder-host-lock" style={{ position: 'fixed', inset: 0, background: '#0A0804', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, zIndex: 9999, overflowY: 'auto' }}>
      <div style={{ maxWidth: 360, width: '100%', textAlign: 'center' }}>
        <img src="/icons/founder-portal-v2-192.png" alt="" width={96} height={96} style={{ borderRadius: 24, margin: '0 auto 16px' }} />
        <h1 style={{ fontSize: 22, fontWeight: 800, color: '#D4AF37' }}>AfriSOS FoundPort</h1>
        <p style={{ fontSize: 14, marginTop: 8, opacity: 0.85 }}>
          {signedIn ? 'Ce compte n\'a pas accès à cette porte.' : 'Porte privée. Connecte-toi avec le compte Fondateur.'}
        </p>
        {err && <p style={{ fontSize: 13, marginTop: 12, color: '#fca5a5' }}>{err}</p>}

        {signedIn ? (
          <button type="button" onClick={onSignOut} style={grey}>Se déconnecter</button>
        ) : mode === 'menu' ? (
          <>
            <button type="button" disabled={busy} onClick={() => run(async () => { await onSignIn(); })} style={gold}>
              {busy ? '...' : 'Continuer avec Google'}
            </button>
            <button type="button" onClick={() => { setErr(''); setMode('email'); }} style={grey}>Continuer avec e-mail</button>
            <button type="button" onClick={() => { setErr(''); setMode('phone'); }} style={grey}>Continuer avec un numéro de téléphone</button>
            <button type="button" disabled style={{ ...grey, opacity: 0.55, cursor: 'not-allowed' }}>Apple (Bientôt disponible)</button>
          </>
        ) : mode === 'email' ? (
          <form onSubmit={(e) => { e.preventDefault(); run(() => signInWithEmail(email.trim(), password)); }}>
            <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-mail" style={field} />
            <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mot de passe" style={field} />
            <button type="submit" disabled={busy || !email || !password} style={gold}>{busy ? '...' : 'Se connecter'}</button>
            <button type="button" onClick={() => { setErr(''); setMode('menu'); }} style={grey}>Autres modes de connexion</button>
          </form>
        ) : (
          <div>
            {!confirmation ? (
              <form onSubmit={(e) => { e.preventDefault(); run(async () => { setConfirmation(await sendPhoneOtp(phone.trim(), 'recaptcha-founder-lock')); }); }}>
                <input type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+225 07 00 00 00 00" style={field} />
                <button type="submit" disabled={busy || phone.trim().length < 8} style={gold}>{busy ? '...' : 'Recevoir le code par SMS'}</button>
              </form>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); run(() => confirmPhoneOtp(confirmation, otp.trim())); }}>
                <input type="text" inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="Code reçu par SMS" style={field} />
                <button type="submit" disabled={busy || otp.trim().length < 4} style={gold}>{busy ? '...' : 'Valider'}</button>
              </form>
            )}
            <div id="recaptcha-founder-lock" />
            <button type="button" onClick={() => { setErr(''); setConfirmation(null); setMode('menu'); }} style={grey}>Autres modes de connexion</button>
          </div>
        )}
      </div>
    </div>
  );
};
