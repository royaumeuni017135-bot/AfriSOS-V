import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';

describe('Fondateur : interrupteur « SMS pour les citoyens »', () => {
  const ui = fs.readFileSync('src/components/founder/SmsCounter.tsx', 'utf8');
  const srv = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/founder/founderSmsStatusAndPlan.ts', 'utf8');
  it('le compteur SMS (en-tête fondateur) contient l\'interrupteur', () => {
    expect(ui.includes('data-testid="sms-citizens-toggle"')).toBe(true);
    expect(ui.includes("'/api/founder/sms-server-enabled'")).toBe(true);
    expect(ui.includes('smsServerEnabled?: boolean')).toBe(true);
  });
  it('la route serveur est réservée au Fondateur et n\'accepte qu\'un booléen', () => {
    const i = srv.indexOf('app.post("/api/founder/sms-server-enabled"');
    expect(i).toBeGreaterThan(0);
    const body = srv.slice(i, i + 900);
    expect(body.includes('verifyFounderAuth(req)')).toBe(true);
    expect(body.includes('typeof req.body?.enabled !== "boolean"')).toBe(true);
    expect(body.includes('publicConfig')).toBe(true);
    expect(body.includes('smsServerEnabled: req.body.enabled')).toBe(true);
  });
  it('l\'état est renvoyé par sms-status', () => {
    expect(srv.includes('smsServerEnabled: await (async () =>')).toBe(true);
  });
});
