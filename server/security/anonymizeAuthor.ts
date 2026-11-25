import crypto from "crypto";

/**
 * Nom affiché à la place d'un membre dont le compte a été supprimé définitivement.
 * « Ancien membre-7K2Q » : 4 caractères (lettres + chiffres, sans 0/O/1/I pour éviter les confusions),
 * toujours les mêmes pour une même personne (ses publications se reconnaissent entre elles),
 * mais impossible à relier au compte d'origine.
 */
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function anonymousAuthorLabel(uid: string): string {
  const h = crypto.createHash("sha256").update(`afrisos-ancien-membre:${uid}`).digest();
  let suffix = "";
  for (let i = 0; i < 4; i++) suffix += ALPHABET[h[i] % ALPHABET.length];
  return `Ancien membre-${suffix}`;
}

/** Champs d'identité retirés des contenus restés en ligne (le contenu lui-même reste). */
export const AUTHOR_IDENTITY_FIELDS_TO_REMOVE = [
  "authorAvatar",
  "authorAvatarFrameId",
  "authorAvatarAuraId",
  "authorAvatarAccessoryId",
  "authorPublicId",
  "authorBadge",
  "authorLevel",
] as const;
