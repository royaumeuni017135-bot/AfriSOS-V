import { SentinelleUser } from '../types';

export interface UserStatusOptions {
  isSentinelModuleActive?: boolean;
  authCreationTime?: string | null;
}

/**
 * Règle universelle et centralisée de libellé de statut citoyen / rôle :
 * 1. Utilisateur non connecté / Invité -> "Invité"
 * 2. Rôles souverains et métiers (Fondateur, Cofondateur, Admin, Pro, Chauffeur) -> Libellé propre (jamais "Nouveau")
 * 3. Sentinelle -> Uniquement si module actif ET candidature approuvée (status APPROVED ou role SENTINEL)
 * 4. Citoyen standard ->
 *    - Si date de création < 5 jours : "Nouveau"
 *    - Si date de création >= 5 jours : "Membre"
 *    - Si aucune date n'existe (ni Firestore ni Firebase Auth) : "Membre"
 */
export function getUserStatusLabel(
  user?: Partial<SentinelleUser> | null,
  options?: UserStatusOptions | boolean
): string {
  if (!user || user.id === 'guest_user_id' || !user.id) {
    return 'Invité';
  }

  // Support boolean shorthand for isSentinelModuleActive
  const isSentinelModuleActive = typeof options === 'boolean'
    ? options
    : options?.isSentinelModuleActive ?? false;

  const authCreationTime = typeof options === 'object' && options !== null
    ? options.authCreationTime
    : null;

  // 1. Fondateur & Cofondateur (Priorité absolue, exige UID kdeTDfUnE9PlbxzXAA4o5d4gcVw2 ou custom claim supremeFounder)
  const userId = user.id || (user as any).uid || (user as any).authorId;
  const hasSupremeClaim = 
    (user as any).claims?.supremeFounder === true || 
    (user as any).tokenClaims?.supremeFounder === true || 
    (user as any).supremeFounder === true;
  
  const isStrictSupremeFounder = userId === 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2' || hasSupremeClaim;

  if (isStrictSupremeFounder) {
    return '👑 Fondateur Suprême';
  }

  const isCoFounder = (user as any).isCoFounder === true || user.displayRole === 'COFOUNDER';
  if (isCoFounder && isStrictSupremeFounder) {
    return '👑 Cofondateur';
  }

  // 2. Administrateur délégué
  if (user.role === 'ADMIN' || user.displayRole === 'ADMIN') {
    return '🛡️ Administrateur';
  }

  // 3. Rôles Métiers Spécifiques (Chauffeur, Pro)
  if ((user as any).isDriver === true || (user as any).driverStatus === 'VERIFIED') {
    return 'Chauffeur Certifié';
  }

  if ((user as any).isProVerified === true || (user as any).businessRole === 'OWNER') {
    return 'Compte Pro';
  }

  // 4. Sentinelle Officielle (Double validation stricte : Module actif + Candidature approuvée)
  const isSentinelApproved =
    (user.sentinelStatus as string) === 'APPROVED' ||
    user.sentinelStatus === 'ACTIVE' ||
    user.role === 'SENTINEL' ||
    user.role === 'SENIOR_SENTINEL' ||
    user.role === 'LEAD_SENTINEL' ||
    user.isOfficialNeighborhoodSentinelle === true;

  if (isSentinelModuleActive && isSentinelApproved) {
    return 'Sentinelle Officielle';
  }

  // 5. Citoyen Standard : Ancienneté basée sur createdAt ou Firebase Auth
  const rawCreationDate = user.createdAt || authCreationTime;
  if (!rawCreationDate) {
    // Si aucune date n'existe : règle stricte demandée -> "Membre"
    return 'Membre';
  }

  try {
    const createdMs = new Date(rawCreationDate).getTime();
    if (isNaN(createdMs) || createdMs <= 0) {
      return 'Membre';
    }

    const fiveDaysMs = 5 * 24 * 60 * 60 * 1000;
    const accountAgeMs = Date.now() - createdMs;

    if (accountAgeMs < fiveDaysMs && accountAgeMs >= 0) {
      return 'Nouveau';
    }

    return 'Membre';
  } catch {
    return 'Membre';
  }
}
