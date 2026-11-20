/**
 * Comparaison d'adresses e-mail SANS écrire l'adresse en clair dans le code.
 * Le code de l'application est lisible dans le navigateur : on n'y met donc que des empreintes
 * (hachage à sens unique), jamais les adresses elles-mêmes. Fichier sans dépendance : utilisable
 * côté application ET côté serveur.
 */
export function hashEmailForCompare(value: unknown): string {
  const str = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!str) return '';
  let h1 = 0xdeadbeef ^ 7919;
  let h2 = 0x41c6ce57 ^ 7919;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
