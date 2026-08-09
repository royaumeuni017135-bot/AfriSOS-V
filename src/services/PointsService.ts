import { SentinelleLevel, SentinelleUser } from '../types';

export const LEVEL_THRESHOLDS: { level: SentinelleLevel; minPoints: number }[] = [
  { level: 'Nouveau', minPoints: 0 },
  { level: 'Observateur', minPoints: 100 },
  { level: 'Éclaireur', minPoints: 300 },
  { level: 'Sentinelle', minPoints: 700 },
  { level: 'Protecteur', minPoints: 1500 },
  { level: 'Ambassadeur', minPoints: 3000 },
  { level: 'Héros AfriSOS', minPoints: 5000 },
];

export function getLevelForPoints(points: number): SentinelleLevel {
  let matchedLevel: SentinelleLevel = 'Nouveau';
  for (const threshold of LEVEL_THRESHOLDS) {
    if (points >= threshold.minPoints) {
      matchedLevel = threshold.level;
    } else {
      break;
    }
  }
  return matchedLevel;
}

export function getNextLevelThreshold(points: number): { nextLevel: SentinelleLevel | null; requiredPoints: number } {
  for (const threshold of LEVEL_THRESHOLDS) {
    if (points < threshold.minPoints) {
      return { nextLevel: threshold.level, requiredPoints: threshold.minPoints };
    }
  }
  return { nextLevel: null, requiredPoints: 5000 };
}

export interface LevelUpResult {
  hasLeveledUp: boolean;
  oldLevel: SentinelleLevel;
  newLevel: SentinelleLevel;
  updatedUser: SentinelleUser;
}

export function applyPointsToUser(user: SentinelleUser, pointsDelta: number): LevelUpResult {
  const oldLevel = user.level;
  const newPoints = Math.max(0, user.points + pointsDelta);
  const newLevel = getLevelForPoints(newPoints);
  const hasLeveledUp = newLevel !== oldLevel && pointsDelta > 0;

  const updatedUser: SentinelleUser = {
    ...user,
    points: newPoints,
    level: newLevel,
    badgeTitle: newLevel === 'Nouveau' ? 'Citoyen Vigilant' : `${newLevel} AfriSOS`
  };

  return {
    hasLeveledUp,
    oldLevel,
    newLevel,
    updatedUser
  };
}
