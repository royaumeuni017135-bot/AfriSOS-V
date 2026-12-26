import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Tests « contrat » des flux principaux (lecture du code source) :
 * ils échouent si quelqu'un retire par erreur une protection essentielle.
 */
const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');
const server = read('server.ts') + read('server/founder/founderNotify.ts') + read('server/community/communityExtras.ts') + read('server/notifications/authorNotifications.ts') + read('server/integrity/integrityRoutes.ts') + read('server/sos/sosSmsAlertRoutes.ts') + read('server/contacts/trustedContactRoutes.ts');
const rules = read('firestore.rules');

describe('Routes serveur essentielles présentes', () => {
  const routes = [
    '/api/sos/notify-contacts',
    '/api/sos/notify-founder',
    '/api/publications/:id/report',
    '/api/notifications/author-reaction',
    '/api/notifications/author-comment',
    '/api/admin/wallet/manual-credit',
    '/api/admin/receipts'
  ];
  for (const r of routes) {
    it(`route ${r}`, () => {
      expect(server).toContain(`"${r}"`);
    });
  }
});

describe('Règles Firestore : protections clés', () => {
  it('les secrets du moteur IA sont fermés au client', () => {
    const i = rules.indexOf('match /engine_secrets/');
    expect(rules.slice(i, i + 120)).toContain('allow read, write: if false');
  });
  it('le portefeuille et le grand livre ne sont écrits que par le Fondateur/serveur', () => {
    const i = rules.indexOf('match /creditAccounts/');
    expect(rules.slice(i, i + 800)).toContain('allow write: if isFounder()');
    const j = rules.indexOf('match /tokenLedger/');
    expect(rules.slice(j, j + 300)).toContain('allow write: if false');
  });
  it("les SOS ne sont lisibles que par leur auteur ou le Fondateur", () => {
    const i = rules.indexOf('match /sosAlerts/');
    expect(rules.slice(i, i + 300)).toContain('resource.data.userId == request.auth.uid');
  });
  it('les publications exigent un e-mail vérifié pour agir', () => {
    expect(rules).toContain('hasUnverifiedEmail()');
  });
});

describe('Propagation des suppressions (publications / incidents)', () => {
  it("un incident retiré du flux n'est marqué supprimé qu'après vérification getDoc", () => {
    const src = read('src/repositories/IncidentRepository.ts');
    expect(src).toContain('getDoc');
    expect(src).toContain("'removed'");
  });
  it('les flux sont limités et paginables', () => {
    for (const f of ['PublicationRepository', 'IncidentRepository']) {
      const src = read(`src/repositories/${f}.ts`);
      expect(src).toContain('limit(');
      expect(src).toContain('loadMoreFeed');
    }
  });
});

describe('Notifications : pas de copie locale chez l’auteur de l’action', () => {
  it('AuthorReactionNotificationService passe par le serveur', () => {
    const src = read('src/services/AuthorReactionNotificationService.ts');
    expect(src).toContain('/api/notifications/author-reaction');
  });
});

describe('Reçus e-mail', () => {
  it('relance automatique des envois échoués, avec plafond', () => {
    expect(server).toContain('retryFailedReceipts');
    expect(readFileSync('server/receipts/receipts.ts', 'utf8')).toContain('attempts >= 5');
  });
  it('reçus pour recharge, pack sécurité, jetons et crédit manuel', () => {
    for (const k of ['"TOPUP"', '"SECURITY_PACK"', '"TOKEN_PACK"', '"MANUAL_CREDIT"']) {
      expect(server).toContain(`kind: ${k}`);
    }
  });
  it('le reçu ne bloque jamais l’achat (createReceiptAndSend appelé en void)', () => {
    expect(server).toMatch(/void createReceiptAndSend\(/);
  });
});

describe('Écoutes Firestore bornées', () => {
  it.each([
    ['src/repositories/AlertRepository.ts', 'limit(300)'],
    ['src/components/publications/CommentsBottomSheet.tsx', 'limit(300)'],
    ['src/services/walletService.ts', 'limit(500)'],
    ['src/services/ServiceRequestService.ts', 'limit(500)']
  ])('%s contient %s', (f, token) => {
    expect(read(f)).toContain(token);
  });
});

describe('Export des données personnelles', () => {
  it('route serveur authentifiée et bouton présents', () => {
    expect(server).toContain('"/api/account/export"');
    expect(read('src/components/Views/AboutAfriSOSView.tsx')).toContain('export-my-data-btn');
    expect(read('src/components/Views/ProfileView.tsx')).toContain('profile-export-data-btn');
  });
});

describe('Bandeau de mise à jour et engrenage Fondateur', () => {
  it('bandeau rouge clignotant avec vibration', () => {
    const src = read('src/components/VersionUpdateBanner.tsx');
    expect(src).toContain('#E11D2E');
    expect(src).toContain('afrisosUpdateBlink');
    expect(src).toContain('navigator.vibrate');
  });
  it('plus de bandeau « Mode Inspection », un engrenage flottant à la place', () => {
    const src = read('src/components/ModuleStatusGuard.tsx');
    expect(src).not.toContain('Mode Inspection Fondateur');
    expect(src).toContain('founder-module-gear');
  });
});
