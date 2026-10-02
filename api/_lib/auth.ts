import { adminAuth } from "./firebaseAdmin";

export interface AuthenticatedUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
}

/**
 * Lit l'en-tête "Authorization: Bearer <idToken>" et le valide UNIQUEMENT
 * via adminAuth.verifyIdToken.
 * AUCUN contournement, aucun jeton de test ou décodage manuel autorisé.
 */
export async function verifyRequest(req: any): Promise<AuthenticatedUser | null> {
  const authHeader = req.headers?.authorization || req.headers?.Authorization;
  if (!authHeader || typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
    return null;
  }

  const idToken = authHeader.substring(7).trim();
  if (!idToken) {
    return null;
  }

  try {
    const decodedToken = await adminAuth.verifyIdToken(idToken);
    return {
      uid: decodedToken.uid,
      email: decodedToken.email,
      emailVerified: Boolean(decodedToken.email_verified)
    };
  } catch (error) {
    return null;
  }
}

/**
 * Détermine si un utilisateur est le Fondateur ou Super Fondateur.
 * Exige une adresse email vérifiée (emailVerified: true).
 * Lit UNIQUEMENT FOUNDER_EMAIL et SUPER_FOUNDER_EMAIL. Si les variables sont absentes, retourne false.
 */
export function isFounder(user: AuthenticatedUser | null | undefined): boolean {
  if (!user || !user.email || !user.emailVerified) {
    return false;
  }

  const founderEmail = process.env.FOUNDER_EMAIL?.toLowerCase().trim();
  const superFounderEmail = process.env.SUPER_FOUNDER_EMAIL?.toLowerCase().trim();

  if (!founderEmail && !superFounderEmail) {
    return false;
  }

  const userEmail = user.email.toLowerCase().trim();
  return Boolean(
    (founderEmail && userEmail === founderEmail) ||
    (superFounderEmail && userEmail === superFounderEmail)
  );
}
