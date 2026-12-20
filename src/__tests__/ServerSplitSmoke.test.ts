import { describe, it, expect } from 'vitest';
import { registerSupportRoutes } from '../../server/support/supportRoutes';
import { registerSmsUssdRoutes } from '../../server/sms/smsUssdGateway';
import { registerOutageRoutes } from '../../server/outage/outageRoutes';
import { registerAccountRoutes } from '../../server/account/accountRoutes';
import { registerServiceRequestRoutes } from '../../server/services/serviceRequests';
import { registerPhoneRoutes } from '../../server/phone/phoneRoutes';
import { registerFounderDeviceRoutes } from '../../server/founder/founderDevices';
import { registerFounderSettingsRoutes } from '../../server/founder/founderSettings';
import { registerFounderNotifyRoutes } from '../../server/founder/founderNotify';
import { createReceiptHelpers } from '../../server/receipts/receipts';

// Contrôle de démarrage des morceaux sortis de server.ts : chacun doit se brancher sans erreur
// et déclarer exactement les mêmes routes qu'avant le découpage.
const noop: any = async () => null;
const deps: any = {
  getAdminDb: () => null, getAdminAuth: () => null,
  authenticateFirebaseRequest: noop, verifyFounderAuth: noop, getGeminiClient: noop,
  getPrimaryGeminiModel: () => 'm', sendFounderPushNotification: noop,
  assertModuleOperationalForCitizen: noop, rejectIfEmailUnverified: () => false,
  consumeFirestoreRateLimit: noop, getActiveEngineConfig: () => ({}),
  checkUssdRateLimit: () => true, hashPhoneNumber: (x: any) => String(x), handleUssd: noop,
  buildUssdServices: noop, handleSosNotifyContacts: noop, lookupScamCommunity: noop,
};
function fakeApp() {
  const routes: Record<string, any> = {};
  const app: any = new Proxy({}, { get: (_t, m: string) => (path: string, ...h: any[]) => { routes[`${m} ${path}`] = h[h.length - 1]; } });
  return { app, routes };
}

describe('Morceaux sortis de server.ts : démarrage et routes', () => {
  it.each([
    ['support', registerSupportRoutes, ['post /api/support/message', 'post /api/admin/support/reply', 'post /api/admin/support/close', 'post /api/support/read']],
    ['sms/ussd', registerSmsUssdRoutes, ['post /api/sms/inbound', 'post /api/ussd/callback']],
    ['radar', registerOutageRoutes, ['post /api/outage/report', 'get /api/outage/status', 'post /api/outage/cancel', 'post /api/admin/outage/delete']],
    ['services', registerServiceRequestRoutes, ['post /api/services/request']],
    ['téléphone', registerPhoneRoutes, ['post /api/founder/ussd/simulate', 'post /api/auth/phone/request', 'post /api/auth/phone/verify', 'post /api/phone/link/request', 'post /api/phone/link/verify', 'get /api/phone/link/status', 'post /api/phone/link/unlink-request', 'post /api/phone/link/unlink']],
    ['appareils fondateur', registerFounderDeviceRoutes, ['post /api/founder/devices/ping', 'get /api/founder/devices', 'post /api/founder/devices/revoke', 'get /api/founder/notif-prefs', 'post /api/founder/notif-prefs']],
    ['réglages fondateur', registerFounderSettingsRoutes, ['get /api/founder/switches', 'post /api/founder/switches', 'post /api/founder/maintenance-schedule', 'get /api/founder/seo-pages', 'post /api/founder/seo-pages', 'get /api/founder/quick-status', 'get /api/founder/audit-log']],
    ['prévenir le fondateur', registerFounderNotifyRoutes, ['post /api/sos/notify-founder', 'post /api/suggestions/notify-founder']],
    ['compte', registerAccountRoutes, ['post /api/consent', 'get /api/age/status', 'post /api/age/confirm', 'post /api/profile/home-zone', 'post /api/profile/welcome-done']],
  ])('%s se branche et déclare ses routes', (_n, reg: any, expected: string[]) => {
    const { app, routes } = fakeApp();
    reg(app, deps);
    for (const r of expected) expect(Object.keys(routes)).toContain(r);
  });

  it('reçus : les 4 fonctions existent', () => {
    const h: any = createReceiptHelpers(deps);
    for (const f of ['isReceiptAutoSendEnabled', 'deliverReceiptEmail', 'createReceiptAndSend', 'retryFailedReceipts']) {
      expect(typeof h[f]).toBe('function');
    }
  });

  it('appareils fondateur : fournit la lecture des préférences', () => {
    const { app } = fakeApp();
    const r: any = registerFounderDeviceRoutes(app, deps);
    expect(typeof r.readFounderNotifPrefs).toBe('function');
  });

  it('radar : refuse proprement un signalement sans connexion', async () => {
    const { app, routes } = fakeApp();
    registerOutageRoutes(app, deps);
    let status = 0;
    const res: any = { status(c: number) { status = c; return this; }, json() { return this; } };
    await routes['post /api/outage/report']({ headers: {}, body: {} }, res);
    expect(status).toBe(401);
  });
});
