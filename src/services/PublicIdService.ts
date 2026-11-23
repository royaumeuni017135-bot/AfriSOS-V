/**
 * Identifiant public aléatoire de l'auteur (étape 2 de la protection de l'UID).
 * Il est attribué par le serveur (users/{uid}.publicId) et gardé en mémoire dès la connexion.
 * Lecture synchrone : n'ajoute aucun délai à la publication. S'il n'est pas encore connu,
 * le contenu est publié normalement et sera complété plus tard par le rattrapage Fondateur.
 */
let cached: { uid: string; id: string } | null = null;

const PUBLIC_ID_REGEX = /^p[0-9a-f]{16}$/;

export function setCachedPublicId(uid: string, id: string | undefined | null): void {
  if (uid && typeof id === 'string' && PUBLIC_ID_REGEX.test(id)) cached = { uid, id };
}

export function getCachedPublicId(uid?: string | null): string {
  if (!cached) return '';
  if (uid && cached.uid !== uid) return '';
  return cached.id;
}

export function clearCachedPublicId(): void {
  cached = null;
}

/** Ajoute authorPublicId au contenu à publier si l'identifiant est connu et si l'auteur est bien le compte connecté. */
export function stampAuthorPublicId<T extends Record<string, any>>(payload: T, currentUid?: string | null): T {
  try {
    if (!payload || (payload as any).authorPublicId) return payload;
    const authorId = (payload as any).authorId;
    if (!currentUid || authorId !== currentUid) return payload;
    const id = getCachedPublicId(currentUid);
    return id ? { ...payload, authorPublicId: id } : payload;
  } catch {
    return payload;
  }
}
