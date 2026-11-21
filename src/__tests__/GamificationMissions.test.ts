import { describe, it, expect } from 'vitest';
import {
  MISSION_CATALOG,
  normalizeGamificationConfig,
  effectiveMission,
  pickDailyMissions,
  sanitizeCustomMission,
  allMissions,
} from '../../server/gamification/missions';

describe('Missions et XP par les votes', () => {
  it('est ouvert par défaut mais le Fondateur peut le fermer', () => {
    expect(normalizeGamificationConfig({}).enabled).toBe(true);
    expect(normalizeGamificationConfig({ enabled: false }).enabled).toBe(false);
    expect(normalizeGamificationConfig(undefined).voteXp.minContestors).toBe(3);
  });

  it('seules les missions légendaires donnent des jetons', () => {
    const cfg = normalizeGamificationConfig({ missionOverrides: { d_vote2: { tokens: 99 }, g_recv100: { tokens: 40 } } });
    expect(effectiveMission(MISSION_CATALOG.find(m => m.id === 'd_vote2')!, cfg)!.tokens).toBe(0);
    expect(effectiveMission(MISSION_CATALOG.find(m => m.id === 'g_recv100')!, cfg)!.tokens).toBe(40);
    for (const m of MISSION_CATALOG.filter(x => x.kind !== 'legendary')) expect(m.tokens).toBe(0);
    // les requêtes en plus pour Raphaël peuvent venir de toutes les missions
    expect(MISSION_CATALOG.some(m => m.requests > 0)).toBe(true);
    expect(effectiveMission(MISSION_CATALOG.find(m => m.id === 'l_days14')!, cfg)!.requests).toBe(5);
  });

  it('tire des missions du jour stables dans la journée, sans doublon de groupe', () => {
    const cfg = normalizeGamificationConfig({});
    const a = pickDailyMissions('2026-11-18', cfg).map(m => m.id);
    const b = pickDailyMissions('2026-11-18', cfg).map(m => m.id);
    expect(a).toEqual(b);
    expect(a).toHaveLength(3);
    const groups = pickDailyMissions('2026-11-18', cfg).map(m => m.group);
    expect(new Set(groups).size).toBe(groups.length);
    const days = ['2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21'].map(d => pickDailyMissions(d, cfg).map(m => m.id).join(','));
    expect(new Set(days).size).toBeGreaterThan(1);
  });

  it('respecte la désactivation d\'une mission par le Fondateur', () => {
    const cfg = normalizeGamificationConfig({ missionOverrides: { d_summary: { enabled: false } } });
    for (const d of ['2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22']) {
      expect(pickDailyMissions(d, cfg).some(m => m.id === 'd_summary')).toBe(false);
    }
  });

  it('borne les réglages du Fondateur', () => {
    const cfg = normalizeGamificationConfig({ voteXp: { like: 9999, minContestors: 0 }, dailyMissionCount: 99 });
    expect(cfg.voteXp.like).toBe(50);
    expect(cfg.voteXp.minContestors).toBe(1);
    expect(cfg.dailyMissionCount).toBe(5);
  });

  it('accepte une mission du Fondateur cohérente et refuse les autres', () => {
    const ok = sanitizeCustomMission({ kind: 'daily', metric: 'validationsToday', title: 'Valider 6 signalements', target: 6, xp: 20, tokens: 50 }, 'c_abcd1234');
    expect(ok).not.toBeNull();
    expect(ok!.tokens).toBe(0); // jetons : légendaires seulement
    expect(sanitizeCustomMission({ kind: 'daily', metric: 'likesReceived', title: 'Mauvaise mesure', target: 1, xp: 5 }, 'c_abcd1234')).toBeNull();
    expect(sanitizeCustomMission({ kind: 'legendary', metric: 'likesReceived', title: 'Légende', target: 2000, xp: 800, tokens: 150 }, 'c_zzzz9999')!.tokens).toBe(150);
    expect(sanitizeCustomMission({ kind: 'long', metric: 'usageDays', title: 'ab', target: 3, xp: 5 }, 'c_abcd1234')).toBeNull();
    const cfg = normalizeGamificationConfig({ customMissions: [ok] });
    expect(allMissions(cfg).some(m => m.id === 'c_abcd1234')).toBe(true);
  });
});
