import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import { isMaintenanceActive, getSchedule, nextBoundary, validateSchedule, formatRemaining } from '../utils/maintenance';

const T0 = Date.parse('2026-12-02T12:00:00.000Z');
const H = 3600000;

describe('Maintenance : immédiate ou programmée (règles)', () => {
  it('immédiate : active dès que l\'interrupteur est activé', () => {
    expect(isMaintenanceActive({ maintenanceMode: true }, T0)).toBe(true);
    expect(isMaintenanceActive({ maintenanceMode: false }, T0)).toBe(false);
    expect(isMaintenanceActive(null, T0)).toBe(false);
  });
  it('programmée : active seulement entre le début et la fin', () => {
    const cfg = { maintenanceMode: false, maintenanceStartAt: new Date(T0 + H).toISOString(), maintenanceEndAt: new Date(T0 + 3 * H).toISOString() };
    expect(isMaintenanceActive(cfg, T0)).toBe(false);
    expect(isMaintenanceActive(cfg, T0 + H)).toBe(true);
    expect(isMaintenanceActive(cfg, T0 + 2 * H)).toBe(true);
    expect(isMaintenanceActive(cfg, T0 + 3 * H)).toBe(false);
    expect(nextBoundary(cfg, T0)).toBe(T0 + H);
    expect(nextBoundary(cfg, T0 + 2 * H)).toBe(T0 + 3 * H);
    expect(nextBoundary(cfg, T0 + 4 * H)).toBe(null);
  });
  it('dates incohérentes : ignorées', () => {
    expect(getSchedule({ maintenanceStartAt: 'x', maintenanceEndAt: 'y' })).toBe(null);
    expect(getSchedule({ maintenanceStartAt: new Date(T0 + H).toISOString(), maintenanceEndAt: new Date(T0).toISOString() })).toBe(null);
  });
  it('validation côté serveur', () => {
    const s = new Date(T0 + H).toISOString(); const e = new Date(T0 + 2 * H).toISOString();
    expect(validateSchedule(s, e, T0).ok).toBe(true);
    expect(validateSchedule(e, s, T0).ok).toBe(false);
    expect(validateSchedule('x', e, T0).ok).toBe(false);
    expect(validateSchedule(new Date(T0 - 2 * H).toISOString(), new Date(T0 - H).toISOString(), T0).ok).toBe(false);
    expect(validateSchedule(s, new Date(T0 + 20 * 86400000).toISOString(), T0).ok).toBe(false);
    expect(validateSchedule(new Date(T0 + 100 * 86400000).toISOString(), new Date(T0 + 100 * 86400000 + H).toISOString(), T0).ok).toBe(false);
  });
  it('compte à rebours lisible', () => {
    expect(formatRemaining(30000)).toBe('30 s');
    expect(formatRemaining(45 * 60000)).toBe('45 min');
    expect(formatRemaining(72 * 60000)).toBe('1 h 12 min');
  });
});

describe('Maintenance : branchements', () => {
  const app = fs.readFileSync('src/App.tsx', 'utf8');
  const ctx = fs.readFileSync('src/context/AuthContext.tsx', 'utf8');
  it('l\'application attend l\'état réel avant de s\'afficher (plus de 1 s d\'application avant la maintenance)', () => {
    expect(app.includes('(systemConfigLoaded !== false || configOfflineTimeout)')).toBe(true);
    expect(ctx.includes('if (!snap.metadata.fromCache) setSystemConfigLoaded(true)')).toBe(true);
    expect(ctx.includes('readMaintenanceCache()')).toBe(true);
  });
  it('le Fondateur n\'est jamais bloqué et l\'écran utilise isMaintenanceActive', () => {
    expect(app.includes('isMaintenanceActive(systemConfig, Math.max(maintNow, Date.now())) && !isSuperFounder')).toBe(true);
    expect(app.includes('<MaintenanceScreen')).toBe(true);
  });
  it('l\'écran propose SOS, jeu, plage horaire et compte à rebours', () => {
    const m = fs.readFileSync('src/components/MaintenanceScreen.tsx', 'utf8');
    for (const id of ['maintenance-sos', 'maintenance-game', 'maintenance-range', 'maintenance-remaining', 'maintenance-message']) expect(m.includes(`data-testid="${id}"`)).toBe(true);
    expect(m.includes('On revient bientôt.')).toBe(true);
  });
  it('« Mes interrupteurs » : Confirmer / Programmer, route réservée au Fondateur', () => {
    const f = fs.readFileSync('src/components/founder/FounderSwitchesModal.tsx', 'utf8');
    expect(f.includes('data-testid="maintenance-plan"')).toBe(true);
    expect(f.includes('data-testid="maintenance-now"')).toBe(true);
    const srv = fs.readFileSync('server/founder/founderSettings.ts', 'utf8');
    const i = srv.indexOf('app.post("/api/founder/maintenance-schedule"');
    expect(i).toBeGreaterThan(0);
    expect(srv.slice(i, i + 250).includes('verifyFounderAuth(req)')).toBe(true);
  });
});
