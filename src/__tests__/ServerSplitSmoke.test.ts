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
import { registerPushRoutes, isAllowedPushEndpoint } from '../../server/push/pushRoutes';
import { registerCommunicationsRoutes } from '../../server/communications/communicationsRoutes';
import { registerWheelRoutes } from '../../server/wheel/wheelRoutes';
import { registerStyleShopRoutes } from '../../server/style/styleShop';
import { registerAccountTrashRoutes } from '../../server/account/accountTrash';
import { registerCommunityExtraRoutes } from '../../server/community/communityExtras';
import { registerReferralRoutes } from '../../server/community/referral';
import { registerNeighborhoodRoutes } from '../../server/community/neighborhood';
import { registerScamAdminRoutes } from '../../server/scam/scamAdminRoutes';
import { registerIntegrityRoutes } from '../../server/integrity/integrityRoutes';
import { registerReportAnalyzeRoutes } from '../../server/community/reportAnalyze';
import { registerAvatarPurchaseRoutes } from '../../server/avatars/avatarPurchases';
import { registerAvatarEquipRoutes } from '../../server/avatars/avatarEquip';
import { registerAuthEmailRoutes } from '../../server/auth/authEmailRoutes';
import { registerFounderBackfillRoutes } from '../../server/identity/founderBackfillRoutes';
import { registerAvatarTokenGrantRoutes } from '../../server/avatars/avatarTokenGrant';
import { registerAvatarCatalogRoutes } from '../../server/avatars/avatarCatalog';
import { registerVerificationRoutes } from '../../server/verification/verificationRoutes';
import { registerProBusinessRoutes } from '../../server/pro/proBusiness';
import { registerSecurityPackRoutes } from '../../server/security/securityPack';
import { registerAuthorNotificationRoutes } from '../../server/notifications/authorNotifications';
import { registerWatcherNumberRoutes } from '../../server/watcher/watcherNumbers';
import { createMissingPersons } from '../../server/missing/missingPersons';
import { registerLostFoundRoutes } from '../../server/lostFound/lostFoundRoutes';
import { registerScamCheckRoutes, registerScamReportRoute } from '../../server/scam/scamCitizenRoutes';
import { registerSignedUrlRoutes } from '../../server/storage/signedUrlRoutes';
import { createReceiptHelpers } from '../../server/receipts/receipts';
import { registerWalletRoutes } from '../../server/wallet/walletRoutes';
import { registerCommerceRoutes } from '../../server/wallet/commerceRoutes';
import { createSaspayDeps } from '../../server/wallet/saspayDeps';

// Contrôle de démarrage des morceaux sortis de server.ts : chacun doit se brancher sans erreur
// et déclarer exactement les mêmes routes qu'avant le découpage.
const noop: any = async () => null;
const deps: any = {
  isBackgroundJobsDisabled: true, authorReactionRateLimitStore: new Map(), authorCommentRateLimitStore: new Map(), serverAuthorReactionWindows: new Map(),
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
    ['notifications push', registerPushRoutes, ['get /api/notifications/vapid-public-key', 'post /api/notifications/subscribe', 'post /api/notifications/unsubscribe', 'post /api/notifications/test', 'post /api/notifications/test-sos', 'post /api/founder/sentinel-profiles/purge-private-fields', 'post /api/sms/test', 'get /api/notifications/devices', 'post /api/notifications/reset-devices', 'delete /api/notifications/devices/:tokenId']],
    ['notifications auteur', registerAuthorNotificationRoutes, ['get /api/citizen/notifications', 'post /api/notifications/author-reaction', 'post /api/notifications/author-comment']],
    ['numéros de veilleur', registerWatcherNumberRoutes, ['get /api/watcher-numbers/catalog', 'post /api/admin/watcher-numbers/update-category-price', 'post /api/admin/watcher-numbers/update-number', 'post /api/admin/watcher-numbers/add-number', 'post /api/admin/watcher-numbers/delete-number', 'post /api/admin/watcher-numbers/toggle-block', 'post /api/watcher-numbers/request', 'get /api/watcher-numbers/my-requests', 'get /api/admin/watcher-numbers/requests', 'post /api/admin/watcher-numbers/process-request', 'post /api/admin/watcher-numbers/backfill-owners', 'post /api/watcher-numbers/purchase']],
    ['intégrité', registerIntegrityRoutes, ['post /api/publications/:id/report', 'post /api/alerts/:id/acknowledge', 'post /api/alerts/:id/doubt']],
    ['analyse signalement', registerReportAnalyzeRoutes, ['post /api/report/analyze']],
    ['achats avatars et boutique Raphaël', registerAvatarPurchaseRoutes, ['post /api/raphael/shop/buy', 'post /api/avatars/purchase']],
    ['équipement d\'avatar', registerAvatarEquipRoutes, ['post /api/avatars/equip']],
    ['e-mails d\'authentification', registerAuthEmailRoutes, ['post /api/auth/send-verification-email', 'post /api/auth/password-reset']],
    ['rattrapage identifiants publics', registerFounderBackfillRoutes, ['post /api/founder/backfill-public-ids', 'post /api/founder/backfill-author-public-ids']],
    ['octroi jetons avatars', registerAvatarTokenGrantRoutes, ['post /api/admin/avatars/grant-tokens', 'post /api/admin/tokens/credit']],
    ['catalogue avatars et packs', registerAvatarCatalogRoutes, ['post /api/admin/avatars/seed', 'post /api/admin/avatars/update', 'get /api/pricing/launch', 'get /api/tokens/packs', 'post /api/admin/tokens/packs/update', 'post /api/admin/tokens/packs/delete', 'post /api/admin/tokens/packs/seed']],
    ['vérification identité', registerVerificationRoutes, ['post /api/verification/request', 'get /api/verification/my-request', 'post /api/verification/supplement', 'get /api/admin/verification/requests', 'post /api/admin/verification/review', 'get /api/admin/verification/signed-url']],
    ['pro business', registerProBusinessRoutes, ['post /api/pro/business/create', 'post /api/pro/business/delete', 'post /api/pro/member/add', 'post /api/pro/vehicle/add']],
    ['pack sécurité', registerSecurityPackRoutes, ['get /api/security-packs', 'post /api/admin/security-packs/update', 'post /api/admin/security-packs/delete', 'post /api/admin/security-packs/settings', 'post /api/admin/security-packs/trial-settings', 'post /api/security-packs/trial/start', 'get /api/security-packs/me', 'post /api/security-packs/purchase']],
    ['arnaques (fondateur)', registerScamAdminRoutes, ['get /api/admin/scam/pending', 'post /api/admin/scam/review']],
    ['arnaques (vérification)', registerScamCheckRoutes, ['get /api/scam/trending', 'post /api/scam/check']],
    ['arnaques (signalement)', registerScamReportRoute, ['post /api/scam/report']],
    ['liens sécurisés', registerSignedUrlRoutes, ['get /api/admin/identity/signed-url', 'get /api/admin/wallet/proof-signed-url', 'get /api/admin/system/env-status']],
    ['communications', registerCommunicationsRoutes, ['get /api/communications', 'post /api/communications/seen', 'get /api/sentinel/invitation', 'post /api/sentinel/invitation/check', 'post /api/sentinel/invitation/respond', 'get /api/founder/communications', 'post /api/founder/communications', 'delete /api/founder/communications/:id', 'get /api/founder/campaigns', 'post /api/founder/campaigns', 'post /api/founder/campaigns/:id/status', 'delete /api/founder/campaigns/:id', 'get /api/campaigns/current']],
    ['roue', registerWheelRoutes, ['get /api/wheel/state', 'post /api/wheel/accept-tos', 'post /api/wheel/spin', 'post /api/founder/wheel/restore', 'get /api/founder/wheel/settings', 'post /api/founder/wheel/settings', 'get /api/founder/test-tokens/status', 'post /api/founder/test-tokens/set-code', 'post /api/founder/test-tokens/credit', 'post /api/founder/test-tokens/reset', 'get /api/founder/wheel/stats']],
    ['boutique de style', registerStyleShopRoutes, ['get /api/style/catalog', 'get /api/shop/first-purchase-perk', 'post /api/style/purchase', 'post /api/style/equip', 'post /api/founder/wallpaper', 'get /api/founder/style/settings', 'post /api/founder/style/settings', 'get /api/founder/style/stats']],
    ['corbeille de compte', registerAccountTrashRoutes, ['post /api/account/delete-request', 'get /api/founder/trash', 'post /api/founder/trash/restore', 'post /api/founder/trash/permanently-delete', 'post /api/founder/trash/empty', 'post /api/founder/trash/purge-expired', 'post /api/founder/migrate-partners-contact']],
    ['communauté (suite)', registerCommunityExtraRoutes, ['get /api/transparency/summary', 'post /api/presence/ping', 'get /api/founder/connections', 'get /api/founder/community-stats', 'post /api/account/export', 'get /api/founder/reference-data/:docId', 'put /api/founder/reference-data/:docId']],
    ['parrainage', registerReferralRoutes, ['post /api/referral/my-code', 'get /api/referral/status', 'post /api/referral/redeem', 'get /api/founder/referral/settings', 'post /api/founder/referral/settings', 'get /api/founder/referral/pending', 'post /api/founder/referral/reward']],
    ['voisinage', registerNeighborhoodRoutes, ['get /api/neighborhood/groups', 'post /api/neighborhood/groups', 'post /api/neighborhood/join', 'post /api/neighborhood/:id/leave', 'get /api/neighborhood/:id/messages', 'post /api/neighborhood/:id/messages', 'post /api/neighborhood/:id/messages/:msgId/report', 'delete /api/neighborhood/:id/messages/:msgId']],
    ['compte', registerAccountRoutes, ['post /api/consent', 'get /api/age/status', 'post /api/age/confirm', 'post /api/profile/home-zone', 'post /api/profile/welcome-done']],
    ['portefeuille', registerWalletRoutes, ['post /api/wallet/spend', 'get /api/wallet/balance', 'post /api/admin/wallet/validate-topup', 'post /api/admin/wallet/manual-credit', 'post /api/admin/wallet/update-config', 'post /api/wallet/tokens/buy']],
    ['commerce', registerCommerceRoutes, ['get /api/admin/promo-codes', 'post /api/admin/promo-codes', 'post /api/admin/promo-codes/:code/active', 'post /api/admin/commissions', 'post /api/subscriptions/request', 'get /api/admin/receipts', 'post /api/admin/receipts/settings', 'post /api/admin/receipts/resend']],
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

  it('portefeuille et saspay : retournent les handlers et dépendances attendus', () => {
    const { app } = fakeApp();
    const w: any = registerWalletRoutes(app, deps);
    expect(typeof w.handleWalletSpend).toBe('function');
    expect(typeof w.handleWalletTopupRequest).toBe('function');
    const sp: any = createSaspayDeps({ ...deps, verifyRecaptchaToken: noop, getEntitlementOffer: noop, grantEntitlement: noop, resolveAdminRole: noop, computeServerAuthorTrustSnapshot: noop, getEffectivePricing: noop });
    expect(typeof sp.rawBodyParser).toBe('function');
    expect(typeof sp.resolveOffer).toBe('function');
    expect(typeof sp.fulfillOffer).toBe('function');
  });

  it('appareils fondateur : fournit la lecture des préférences', () => {
    const { app } = fakeApp();
    const r: any = registerFounderDeviceRoutes(app, deps);
    expect(typeof r.readFounderNotifPrefs).toBe('function');
  });

  it('push : n\'accepte que les vrais services de notification', () => {
    expect(isAllowedPushEndpoint('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
    expect(isAllowedPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true);
    expect(isAllowedPushEndpoint('http://fcm.googleapis.com/x')).toBe(false);
    expect(isAllowedPushEndpoint('https://evil.example.com/x')).toBe(false);
  });

  it('objets perdus et retrouvés : déclare les routes citoyennes', () => {
    const { app, routes } = fakeApp();
    registerLostFoundRoutes(app, deps);
    expect(Object.keys(routes)).toContain('get /api/lost-found');
    expect(Object.keys(routes)).toContain('post /api/lost-found');
    expect(Object.keys(routes)).toContain('post /api/lost-found/:id/tip');
    expect(Object.keys(routes)).toContain('post /api/lost-found/:id/close');
  });

  it('personnes disparues : branche ses routes et fournit ses fonctions', () => {
    const { app, routes: rt } = fakeApp() as any;
    const r: any = createMissingPersons(app, { ...deps, isBackgroundJobsDisabled: true } as any);
    for (const n of ['handleCreateMissingPerson', 'handleListMissingPersons', 'purgeExpiredMissingPersonPhotos', 'setMissingPersonR2TestHooks', 'runMissingPersonsWeeklyReminders']) {
      expect(typeof r[n]).toBe('function');
    }
    const routes = Object.keys(rt);
    expect(routes).toContain('get /api/missing-persons/config');
    expect(routes).toContain('post /api/missing-persons/:id/tip');
    expect(routes).toContain('post /api/admin/missing-persons/:id/moderate');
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
