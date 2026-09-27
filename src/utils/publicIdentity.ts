import { SentinelleUser, SentinelProfile, Incident, CitizenPublication } from '../types';
import { FOUNDER_EMAIL } from '../services/SentinelService';

/**
 * Generates a deterministic, stable, and permanent public pseudonym for a user.
 * Format: "Veilleur-XXXX" for regular citizens, "Sentinelle-XXXX" for accredited sentinels.
 */
export function generateStablePublicPseudo(userId?: string, role?: string, authorName?: string): string {
  if (!userId && !authorName) {
    return 'Veilleur-1001';
  }

  const sourceKey = userId || authorName || 'citizen_anon';
  let hash = 0;
  for (let i = 0; i < sourceKey.length; i++) {
    hash = (hash << 5) - hash + sourceKey.charCodeAt(i);
    hash |= 0;
  }
  
  const numericCode = Math.abs(hash % 9000) + 1000;
  const isSentinel = role === 'SENTINEL' || role === 'SENIOR_SENTINEL' || role === 'LEAD_SENTINEL';
  const prefix = isSentinel ? 'Sentinelle' : 'Veilleur';
  
  return `${prefix}-${numericCode}`;
}

/**
 * Determines whether an author is an accredited Sentinel, Founder, or Official.
 */
export function isSentinelOrFounder(author: {
  authorId?: string;
  authorEmail?: string;
  userEmail?: string;
  role?: string;
  authorLevel?: string;
  isOfficialNeighborhoodSentinelle?: boolean;
  authorName?: string;
}): boolean {
  if (!author) return false;
  
  const email = (author.authorEmail || author.userEmail || '').toLowerCase().trim();
  const target1 = FOUNDER_EMAIL.toLowerCase().trim();
  const target2 = 'royaumeuni017135@gmail.com';
  if (email && (email === target1 || email === target2)) return true;

  if (author.role === 'SENTINEL' || author.role === 'SENIOR_SENTINEL' || author.role === 'LEAD_SENTINEL' || author.role === 'FOUNDER') {
    return true;
  }

  if (author.isOfficialNeighborhoodSentinelle) {
    return true;
  }

  if (
    author.authorLevel === 'Sentinelle' || 
    author.authorLevel === 'Protecteur' || 
    author.authorLevel === 'Ambassadeur' || 
    author.authorLevel === 'Héros AfriSOS'
  ) {
    return true;
  }

  // Pre-populated official sentinels in demo/mock data
  const officialNames = ['Awa Koné', 'Moussa Diop', 'Fatou Bamba', 'Koffi Mensah'];
  if (author.authorName && officialNames.includes(author.authorName)) {
    return true;
  }

  return false;
}

/**
 * Returns the public display name for an author.
 * - Sentinels / Founders / Officials -> Real Name (authorName)
 * - Citizens -> Permanent Pseudonym (authorPseudo or publicPseudo or generated)
 */
export function getPublicAuthorName(author: {
  authorId?: string;
  authorName?: string;
  authorPseudo?: string;
  publicPseudo?: string;
  authorLevel?: string;
  role?: string;
  authorEmail?: string;
  userEmail?: string;
  isOfficialNeighborhoodSentinelle?: boolean;
}): string {
  if (!author) return 'Veilleur-1000';

  if (isSentinelOrFounder(author)) {
    return author.authorName || author.publicPseudo || author.authorPseudo || 'Sentinelle Officielle';
  }

  // Regular citizen -> Pseudonym only
  if (author.publicPseudo) return author.publicPseudo;
  if (author.authorPseudo) return author.authorPseudo;

  return generateStablePublicPseudo(author.authorId, author.role, author.authorName);
}
