/**
 * Mots interdits dans la bio (présentation) des citoyens : titres réservés à l'équipe AfriSOS
 * et mots qui font passer quelqu'un pour une autorité. Le Fondateur n'est pas concerné.
 * Pour ajouter ou retirer un mot, modifier ces deux listes.
 */

// Repérés même collés ou écrits avec des espaces/tirets (ex : « f o n d a t e u r »)
const STRONG_TERMS = [
  'fondateur', 'fondatrice', 'cofondateur', 'cofondatrice',
  'administrateur', 'administratrice', 'moderateur', 'moderatrice',
  'equipe afrisos', 'support afrisos', 'afrisos officiel', 'officiel afrisos',
  'compte officiel', 'compte verifie', 'compte certifie',
  'service client', 'police nationale', 'gendarmerie nationale'
];

// Repérés seulement comme mots entiers (pour éviter les faux positifs)
const WORD_TERMS = ['admin', 'administration', 'officiel', 'officielle', 'modo', 'moderation'];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's' };

function normalize(input: string): string {
  return String(input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[0134 57@$]/g, (c) => LEET[c] ?? c)
    .replace(/[^a-z\s-]/g, ' ')
    .replace(/-/g, ' ');
}

/** Retourne le premier mot interdit trouvé dans le texte, ou null si le texte est propre. */
export function findForbiddenProfileWord(text: string): string | null {
  if (!text) return null;
  const spaced = normalize(text).replace(/\s+/g, ' ').trim();
  const compact = spaced.replace(/\s+/g, '');
  for (const term of STRONG_TERMS) {
    if (compact.includes(term.replace(/\s+/g, ''))) return term;
  }
  const words = spaced.split(' ');
  for (const term of WORD_TERMS) {
    if (words.includes(term)) return term;
  }
  return null;
}
