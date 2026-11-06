import { describe, it, expect, vi, beforeEach } from 'vitest';
import { 
  ALL_BADGES, 
  REPORTED_BADGE_IDS, 
  SERVER_ATTRIBUTABLE_BADGE_IDS, 
  computeBadgeProgress 
} from '../../shared/badges';

vi.mock('vite', () => ({
  createServer: vi.fn()
}));

import { 
  handleCheckBadges, 
  handleCelebrateBadge, 
  inMemoryBadgeUsers, 
  generateBadgeCongrats,
  badgesCheckRateLimiter
} from '../../../server';

describe('Système Souverain d\'Attribution et de Célébration des Badges', () => {
  beforeEach(() => {
    inMemoryBadgeUsers.clear();
    vi.clearAllMocks();
  });

  it('1. Attribution côté serveur : débloque b1 (1er signalement) et b4 (5 confirmations) sur données serveur fiables', async () => {
    const testUid = 'user_badges_test_1';
    inMemoryBadgeUsers.set(testUid, {
      id: testUid,
      contributions: 1, // 1 signalement
      totalReports: 1,
      totalConfirmations: 5, // 5 confirmations
      points: 50,
      trustScore: 60,
      badges: []
    });

    const req: any = {
      badgeTestAuthUser: { uid: testUid, email: 'citoyen@afrisos.org' },
      body: {}
    };

    let responseData: any = null;
    const res: any = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockImplementation((data) => {
        responseData = data;
        return res;
      })
    };

    await handleCheckBadges(req, res);

    expect(responseData).not.toBeNull();
    expect(responseData.success).toBe(true);
    expect(responseData.newlyUnlocked).toBeDefined();

    const newlyUnlockedIds = responseData.newlyUnlocked.map((b: any) => b.id);
    expect(newlyUnlockedIds).toContain('b1'); // 1 signalement
    expect(newlyUnlockedIds).toContain('b4'); // 5 confirmations
    expect(newlyUnlockedIds).not.toContain('b2'); // 5 signalements requis
    expect(newlyUnlockedIds).not.toContain('b6'); // 500 XP requis

    // Vérifier que les badges sont persistés dans l'utilisateur serveur
    const userInDb = inMemoryBadgeUsers.get(testUid);
    const dbB1 = userInDb.badges.find((b: any) => b.id === 'b1');
    const dbB4 = userInDb.badges.find((b: any) => b.id === 'b4');
    expect(dbB1?.unlocked).toBe(true);
    expect(dbB4?.unlocked).toBe(true);
    expect(dbB1?.unlockedAt).toBeDefined();
    expect(dbB1?.congratsMessage).toBeTruthy();
  });

  it('2. Idempotence : un badge débloqué n\'est jamais redonné ni écrasé lors des vérifications suivantes', async () => {
    const testUid = 'user_badges_test_2';
    const originalDate = '2026-01-15T10:00:00.000Z';
    inMemoryBadgeUsers.set(testUid, {
      id: testUid,
      contributions: 1,
      totalReports: 1,
      totalConfirmations: 0,
      points: 10,
      trustScore: 50,
      badges: [
        {
          id: 'b1',
          name: 'Premier Signalement',
          unlocked: true,
          unlockedAt: originalDate,
          celebratedAt: '2026-01-15T10:05:00.000Z'
        }
      ]
    });

    const req: any = {
      badgeTestAuthUser: { uid: testUid },
      body: {}
    };

    let responseData: any = null;
    const res: any = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockImplementation((data) => {
        responseData = data;
        return res;
      })
    };

    await handleCheckBadges(req, res);

    expect(responseData.success).toBe(true);
    // Aucune nouvelle attribution : newlyUnlocked est vide
    expect(responseData.newlyUnlocked).toEqual([]);

    // La date et l'état d'origine sont strictement préservés
    const userInDb = inMemoryBadgeUsers.get(testUid);
    const b1 = userInDb.badges.find((b: any) => b.id === 'b1');
    expect(b1.unlockedAt).toBe(originalDate);
    expect(b1.celebratedAt).toBe('2026-01-15T10:05:00.000Z');
  });

  it('3. Badges reportés (b3, b7, b9) : ne sont PAS attribués même si le client prétend avoir les compteurs', async () => {
    const testUid = 'user_badges_test_3';
    inMemoryBadgeUsers.set(testUid, {
      id: testUid,
      contributions: 20,
      totalReports: 20,
      totalConfirmations: 20,
      points: 5000,
      trustScore: 95,
      // Le client prétend avoir 10 quartiers et 10 photos
      clientReportedDistrictsCount: 10,
      clientReportedPhotosCount: 10,
      badges: []
    });

    const req: any = {
      badgeTestAuthUser: { uid: testUid },
      body: {}
    };

    let responseData: any = null;
    const res: any = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockImplementation((data) => {
        responseData = data;
        return res;
      })
    };

    await handleCheckBadges(req, res);

    expect(responseData.success).toBe(true);
    const newlyUnlockedIds = responseData.newlyUnlocked.map((b: any) => b.id);

    // Les badges reportés ne doivent absolument pas être débloqués
    expect(newlyUnlockedIds).not.toContain('b3'); // Explorateur (3 quartiers différents)
    expect(newlyUnlockedIds).not.toContain('b7'); // Photographe (3 preuves visuelles)
    expect(newlyUnlockedIds).not.toContain('b9'); // Héros du Mois (leader régional)

    // Les badges attribuables admissibles sont bien débloqués
    expect(newlyUnlockedIds).toContain('b1');
    expect(newlyUnlockedIds).toContain('b2');
    expect(newlyUnlockedIds).toContain('b4');
    expect(newlyUnlockedIds).toContain('b5');
    expect(newlyUnlockedIds).toContain('b6');
    expect(newlyUnlockedIds).toContain('b8');
  });

  it('4. Célébration souveraine (/api/badges/celebrate) : marque celebratedAt pour empêcher un double pop-up', async () => {
    const testUid = 'user_badges_test_4';
    inMemoryBadgeUsers.set(testUid, {
      id: testUid,
      badges: [
        {
          id: 'b1',
          name: 'Premier Signalement',
          unlocked: true,
          unlockedAt: '2026-11-05T12:00:00.000Z'
        }
      ]
    });

    const req: any = {
      badgeTestAuthUser: { uid: testUid },
      body: { badgeId: 'b1' }
    };

    let responseData: any = null;
    const res: any = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockImplementation((data) => {
        responseData = data;
        return res;
      })
    };

    await handleCelebrateBadge(req, res);

    expect(responseData.success).toBe(true);
    expect(responseData.badgeId).toBe('b1');
    expect(responseData.celebratedAt).toBeDefined();

    // Vérifier persistance du celebratedAt
    const userInDb = inMemoryBadgeUsers.get(testUid);
    const b1 = userInDb.badges.find((b: any) => b.id === 'b1');
    expect(b1.celebratedAt).toBe(responseData.celebratedAt);
  });

  it('5. Message de félicitations : fallback encourageant en français si Gemini est indisponible ou timed out', async () => {
    const defaultMsg = 'Bravo pour votre premier signalement civique ! Votre vigilance renforce la sécurité de tous.';
    const msg = await generateBadgeCongrats('Premier Signalement', defaultMsg);

    expect(msg).toBeTruthy();
    expect(msg.length).toBeLessThanOrEqual(200);
    expect(typeof msg).toBe('string');
  });

  it('6. Calcul de la progression dans l\'onglet Badges (computeBadgeProgress)', () => {
    const b2Def = ALL_BADGES.find(b => b.id === 'b2')!; // Target 5 signalements
    const progressMid = computeBadgeProgress(b2Def, {
      totalReports: 3,
      totalConfirmations: 1,
      points: 120,
      trustScore: 50,
      unlocked: false
    });

    expect(progressMid.current).toBe(3);
    expect(progressMid.target).toBe(5);
    expect(progressMid.percent).toBe(60);
    expect(progressMid.progressLabel).toBe('3 / 5 signalements');
    expect(progressMid.isUnlocked).toBe(false);

    // Quand débloqué
    const progressUnlocked = computeBadgeProgress(b2Def, {
      totalReports: 5,
      unlocked: true,
      unlockedAt: '2026-11-05T00:00:00.000Z'
    });
    expect(progressUnlocked.percent).toBe(100);
    expect(progressUnlocked.isUnlocked).toBe(true);

    // Badge reporté (b3)
    const b3Def = ALL_BADGES.find(b => b.id === 'b3')!;
    const progressB3 = computeBadgeProgress(b3Def, {
      totalReports: 10,
      unlocked: false
    });
    expect(progressB3.isServerMeasurable).toBe(false);
    expect(progressB3.unsupportedReason).toBeTruthy();
  });

  it('8. Attribution complète par familles de critères (Publications, Ancienneté, XP, Raphaël, Confiance, Entraide, Fondateur)', async () => {
    const testUid = 'user_badges_full_families';
    inMemoryBadgeUsers.set(testUid, {
      id: testUid,
      contributions: 10,
      totalReports: 10,
      totalConfirmations: 25,
      points: 1200,
      trustScore: 85,
      createdAt: new Date(Date.now() - 35 * 24 * 60 * 60 * 1000).toISOString(), // 35 jours
      mockPublicationsCount: 10,
      mockScamReportsCount: 1,
      mockServiceRequestsCount: 1,
      mockSharedLocationsCount: 1,
      mockRaphaelLevel: 5,
      mockRaphaelCheckins: 3,
      mockFounderDistinctions: ['b31'], // Décoré par le fondateur
      badges: []
    });

    const req: any = {
      badgeTestAuthUser: { uid: testUid, email: 'full_test@afrisos.org' },
      body: {}
    };

    let responseData: any = null;
    const res: any = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockImplementation((data) => {
        responseData = data;
        return res;
      })
    };

    await handleCheckBadges(req, res);

    expect(responseData.success).toBe(true);
    const unlockedIds = responseData.newlyUnlocked.map((b: any) => b.id);

    // Famille 1 : Signalements (10 signalements -> b1, b2, b10)
    expect(unlockedIds).toContain('b1');
    expect(unlockedIds).toContain('b2');
    expect(unlockedIds).toContain('b10');
    expect(unlockedIds).not.toContain('b11'); // 25 requis

    // Famille 2 : Confirmations (25 confirmations -> b4, b13)
    expect(unlockedIds).toContain('b4');
    expect(unlockedIds).toContain('b13');
    expect(unlockedIds).not.toContain('b14'); // 100 requis

    // Famille 3 : Publications (10 publications -> b15, b16)
    expect(unlockedIds).toContain('b15');
    expect(unlockedIds).toContain('b16');

    // Famille 4 : Ancienneté (35 jours -> b17, b18)
    expect(unlockedIds).toContain('b17'); // 7j
    expect(unlockedIds).toContain('b18'); // 30j
    expect(unlockedIds).not.toContain('b19'); // 100j requis

    // Famille 5 : XP (1200 XP -> b20, b6, b8)
    expect(unlockedIds).toContain('b20'); // 100
    expect(unlockedIds).toContain('b6');  // 500
    expect(unlockedIds).toContain('b8');  // 1000
    expect(unlockedIds).not.toContain('b21'); // 5000 requis

    // Famille 6 : Raphaël (Level 5, 3 check-ins -> b22, b23, b24)
    expect(unlockedIds).toContain('b22'); // 1 check-in
    expect(unlockedIds).toContain('b23'); // lvl 3
    expect(unlockedIds).toContain('b24'); // lvl 5
    expect(unlockedIds).not.toContain('b25'); // lvl 10 requis

    // Famille 7 : Fiabilité (10 reports + trust 85 -> b5)
    expect(unlockedIds).toContain('b5');

    // Famille 8 : Entraide (1 arnaque, 1 service, 1 trajet -> b28, b29, b30)
    expect(unlockedIds).toContain('b28');
    expect(unlockedIds).toContain('b29');
    expect(unlockedIds).toContain('b30');

    // Famille 9 : Fondateur (b31 décerné)
    expect(unlockedIds).toContain('b31');
    expect(unlockedIds).not.toContain('b32'); // Non décerné
  });

  it('9. Célébration groupée par batch (/api/badges/celebrate avec badgeIds[])', async () => {
    const testUid = 'user_badges_batch_celebrate';
    inMemoryBadgeUsers.set(testUid, {
      id: testUid,
      badges: [
        { id: 'b1', name: 'Premier Signalement', unlocked: true },
        { id: 'b4', name: 'Observateur', unlocked: true },
        { id: 'b15', name: 'Première Voix', unlocked: true }
      ]
    });

    const req: any = {
      badgeTestAuthUser: { uid: testUid },
      body: { badgeIds: ['b1', 'b4', 'b15'] }
    };

    let responseData: any = null;
    const res: any = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockImplementation((data) => {
        responseData = data;
        return res;
      })
    };

    await handleCelebrateBadge(req, res);

    expect(responseData.success).toBe(true);
    expect(responseData.badgeIds).toEqual(['b1', 'b4', 'b15']);

    // Tous les badges du batch ont bien leur celebratedAt
    const userInDb = inMemoryBadgeUsers.get(testUid);
    for (const id of ['b1', 'b4', 'b15']) {
      const b = userInDb.badges.find((item: any) => item.id === id);
      expect(b.celebratedAt).toBeDefined();
    }
  });
});
