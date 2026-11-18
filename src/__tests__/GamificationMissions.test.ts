import { describe, it, expect } from 'vitest';
import {
  MISSION_CATALOG,
  normalizeGamificationConfig,
  effectiveMission,
  pickDailyMissions,
} from '../../server/gamification/missions';

describe('Missions et XP par les votes', () => {
  it('est désactivé par défaut', () => {
    expect(normalizeGamificationConfig({}).enabled).toBe(false);
    expect(normalizeGamificationConfig(undefined).voteXp.minContestors).toBe(3);
  });

  it('seules les missions légendaires donnent des jetons', () => {
    const cfg = normalizeGamificationConfig({ missionOverrides: { d_vote2: { tokens: 99 }, g_recv100: { tokens: 40 } } });
    expect(effectiveMission(MISSION_CATALOG.find(m => m.id === 'd_vote2')!, cfg)!.tokens).toBe(0);
    expect(effectiveMission(MISSION_CATALOG.find(m => m.id === 'g_recv100')!, cfg)!.tokens).toBe(40);
    for (const m of MISSION_CATALOG.filter(x => x.kind !== 'legendary')) expect(m.tokens).toBe(0);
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
});
