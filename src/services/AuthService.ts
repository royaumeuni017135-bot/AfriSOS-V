import { User as FirebaseUser, onAuthStateChanged } from 'firebase/auth';
import { auth } from '../config/firebase';

/**
 * Service centralisé d'authentification Firebase.
 * Garantit que toute opération nécessitant l'identité utilisateur attend réellement
 * que Firebase Auth ait terminé de restaurer ou d'initialiser la session.
 */
export class AuthService {
  /**
   * Attend et retourne l'utilisateur Firebase réel et authentifié.
   * Ne retourne jamais d'utilisateur inventé ou de profil local.
   * Émet les logs de diagnostic requis.
   */
  static async waitForAuthenticatedUser(timeoutMs = 12000): Promise<FirebaseUser> {

    if (!auth) {
      throw new Error('Service d\'authentification non disponible ou non configuré.');
    }

    // 1. Attendre que Firebase Auth termine son initialisation interne
    try {
      if (typeof auth.authStateReady === 'function') {
        await auth.authStateReady();
      }
    } catch (readyErr) {
      console.warn('[AuthService] authStateReady warning:', readyErr);
    }

    // 2. Vérifier si l'utilisateur est déjà présent
    let currentUser: FirebaseUser | null = auth.currentUser;

    // 3. Si aucun utilisateur n'est immédiatement disponible, attendre onAuthStateChanged
    if (!currentUser) {
      currentUser = await new Promise<FirebaseUser | null>((resolve) => {
        let resolved = false;
        const timer = setTimeout(() => {
          if (!resolved) {
            resolved = true;
            unsubscribe();
            resolve(null);
          }
        }, timeoutMs);

        const unsubscribe = onAuthStateChanged(
          auth,
          (user) => {
            if (!resolved) {
              resolved = true;
              clearTimeout(timer);
              unsubscribe();
              resolve(user);
            }
          },
          (err) => {
            if (!resolved) {
              resolved = true;
              clearTimeout(timer);
              unsubscribe();
              console.warn('[AuthService] onAuthStateChanged error:', err);
              resolve(null);
            }
          }
        );
      });
    }


    // 4. Si toujours aucun utilisateur Firebase réel
    if (!currentUser) {
      throw new Error('Authentification requise : Aucun utilisateur connecté. Veuillez vous connecter avec votre compte Google.');
    }

    // 5. Utilisateur réel présent

    const providerId = currentUser.providerData?.[0]?.providerId || '';
    const providerLabel = providerId.includes('google') 
      ? 'google' 
      : (providerId ? 'autre' : (currentUser.isAnonymous ? 'none' : 'autre'));

    // 6. Récupération du JWT officiel Firebase avec forçage de rafraîchissement
    const token = await currentUser.getIdToken(true);
    const hasToken = Boolean(token && token.trim().length > 0);

    if (!hasToken) {
      throw new Error('Impossible d\'obtenir un token d\'authentification valide.');
    }

    return currentUser;
  }

  /**
   * Obtient le token ID Firebase frais et vérifié sans jamais l'exposer dans les logs.
   */
  static async getIdToken(forceRefresh = true): Promise<{ token: string; user: FirebaseUser }> {
    const user = await this.waitForAuthenticatedUser();
    const token = await user.getIdToken(forceRefresh);
    if (!token || !token.trim()) {
      throw new Error('Session invalide ou vide.');
    }
    return { token, user };
  }
}

export const waitForAuthenticatedUser = AuthService.waitForAuthenticatedUser.bind(AuthService);
export const getFirebaseAuthToken = AuthService.getIdToken.bind(AuthService);
