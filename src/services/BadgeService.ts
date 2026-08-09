import { Badge, SentinelleUser, Incident } from '../types';

export const ALL_BADGES: Omit<Badge, 'unlocked' | 'unlockedAt'>[] = [
  {
    id: 'b1',
    name: 'Premier Signalement',
    description: 'A publié au moins un signalement utile sur le réseau AfriSOS.',
    icon: '🚩',
    category: 'reporter'
  },
  {
    id: 'b2',
    name: 'Reporter Active',
    description: 'A publié 5 signalements validés dans son quartier.',
    icon: '📸',
    category: 'reporter'
  },
  {
    id: 'b3',
    name: 'Explorateur',
    description: 'A signalé des incidents dans au moins 3 quartiers différents.',
    icon: '🧭',
    category: 'special'
  },
  {
    id: 'b4',
    name: 'Observateur Vigilant',
    description: 'A effectué plus de 5 confirmations communautaires.',
    icon: '👁️',
    category: 'community'
  },
  {
    id: 'b5',
    name: 'Sentinelle Locale',
    description: 'A atteint 10 signalements confirmés avec un score de confiance > 80.',
    icon: '🛡️',
    category: 'guardian'
  },
  {
    id: 'b6',
    name: 'Top Contributeur',
    description: 'A dépassé les 500 points d\'expérience sur le réseau.',
    icon: '⭐',
    category: 'community'
  },
  {
    id: 'b7',
    name: 'Photographe',
    description: 'A joint au moins 3 preuves visuelles (photos/vidéos).',
    icon: '📷',
    category: 'reporter'
  },
  {
    id: 'b8',
    name: 'Protecteur',
    description: 'A accumulé plus de 1000 points et protégé sa communauté.',
    icon: '🏆',
    category: 'guardian'
  },
  {
    id: 'b9',
    name: 'Héros du Mois',
    description: 'Leader du classement régional de sécurité.',
    icon: '👑',
    category: 'special'
  }
];

export function checkAndUnlockBadges(user: SentinelleUser, userIncidents: Incident[]): { updatedBadges: Badge[]; newlyUnlocked: Badge[] } {
  const currentBadgesMap = new Map(user.badges.map(b => [b.id, b]));
  const newlyUnlocked: Badge[] = [];

  const updatedBadges: Badge[] = ALL_BADGES.map((badgeDef) => {
    const existing = currentBadgesMap.get(badgeDef.id);
    let shouldUnlock = existing ? existing.unlocked : false;

    // Evaluate conditions if not already unlocked
    if (!shouldUnlock) {
      if (badgeDef.id === 'b1' && user.totalReports >= 1) shouldUnlock = true;
      if (badgeDef.id === 'b2' && user.totalReports >= 5) shouldUnlock = true;
      if (badgeDef.id === 'b3' && user.totalReports >= 3) shouldUnlock = true;
      if (badgeDef.id === 'b4' && user.totalConfirmations >= 5) shouldUnlock = true;
      if (badgeDef.id === 'b5' && user.totalReports >= 10 && user.trustScore >= 80) shouldUnlock = true;
      if (badgeDef.id === 'b6' && user.points >= 500) shouldUnlock = true;
      if (badgeDef.id === 'b7' && userIncidents.filter(i => i.mediaUrl).length >= 1) shouldUnlock = true;
      if (badgeDef.id === 'b8' && user.points >= 1000) shouldUnlock = true;
      if (badgeDef.id === 'b9' && user.points >= 2000) shouldUnlock = true;
    }

    const isNowUnlocked = shouldUnlock;
    const unlockedAt = isNowUnlocked ? (existing?.unlockedAt || 'Aujourd\'hui') : undefined;

    const finalBadge: Badge = {
      ...badgeDef,
      unlocked: isNowUnlocked,
      unlockedAt
    };

    if (isNowUnlocked && (!existing || !existing.unlocked)) {
      newlyUnlocked.push(finalBadge);
    }

    return finalBadge;
  });

  return { updatedBadges, newlyUnlocked };
}
