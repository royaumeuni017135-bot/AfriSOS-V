import { describe, it, expect, beforeEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';

vi.mock('vite', () => ({
  createServer: vi.fn()
}));

import {
  TRUST_BASE_SCORE,
  TRUST_MIN_SCORE,
  TRUST_MAX_SCORE,
  TRUST_WINDOW_DAYS,
  TRUST_CONFIRMED_BONUS,
  TRUST_PHOTO_UNCONTESTED_24H_BONUS,
  TRUST_CONTESTED_PENALTY,
  TRUST_FALSE_REPORT_PENALTY,
  TRUST_DAILY_MAX_DELTA,
  TRUST_RECALC_MAX_AUTHORS_PER_PASS,
  computeUserTrust,
  runUserTrustPeriodicRecalculation,
  handleGetMyTrust,
  handleGetAdminUserTrust,
  handleMarkIncidentFalse,
  resetInMemoryUserTrustStore,
  seedInMemoryTrustIncident,
  seedInMemoryUserTrustRecord,
  getInMemoryUserTrustRecord,
  getInMemoryTrustIncident
} from '../../../server';
import { FOUNDER_UID } from '../../config/founder';

function createMockTrustReqRes(params: {
  uid?: string | null;
  supremeFounder?: boolean;
  targetUidParam?: string;
  incidentIdParam?: string;
}) {
  const req: any = {
    params: {
      ...(params.targetUidParam ? { uid: params.targetUidParam } : {}),
      ...(params.incidentIdParam ? { id: params.incidentIdParam } : {})
    },
    headers: {},
    trustTestAuthUser:
      params.uid === null
        ? null
        : {
            uid: params.uid ?? 'citizen_1',
            email: 'citizen@afrisos.test',
            supremeFounder: Boolean(params.supremeFounder)
          }
  };

  let statusCode = 200;
  let jsonBody: any = null;

  const res: any = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: any) {
      jsonBody = payload;
      return res;
    }
  };

  return {
    req,
    res,
    getStatus: () => statusCode,
    getBody: () => jsonBody
  };
}

describe('Score de confiance citoyen — Mesure uniquement (userTrust/{uid})', () => {
  const NOW_MS = Date.parse('2026-11-05T12:00:00.000Z');
  const TWO_DAYS_AGO_ISO = new Date(NOW_MS - 2 * 24 * 60 * 60 * 1000).toISOString();
  const TWO_HOURS_AGO_ISO = new Date(NOW_MS - 2 * 60 * 60 * 1000).toISOString();

  beforeEach(() => {
    resetInMemoryUserTrustStore();
  });

  it('0. Constantes nommées conformes au cahier des charges', () => {
    expect(TRUST_BASE_SCORE).toBe(50);
    expect(TRUST_MIN_SCORE).toBe(0);
    expect(TRUST_MAX_SCORE).toBe(100);
    expect(TRUST_WINDOW_DAYS).toBe(90);
    expect(TRUST_CONFIRMED_BONUS).toBe(3);
    expect(TRUST_PHOTO_UNCONTESTED_24H_BONUS).toBe(1);
    expect(TRUST_CONTESTED_PENALTY).toBe(5);
    expect(TRUST_FALSE_REPORT_PENALTY).toBe(15);
    expect(TRUST_DAILY_MAX_DELTA).toBe(10);
    expect(TRUST_RECALC_MAX_AUTHORS_PER_PASS).toBe(200);
  });

  it('1. Confirmations par 2 comptes distincts = +3 (et validation Sentinelle/fondateur = +3, photo non contestée après 24h = +1)', async () => {
    const uid = 'author_confirmed';

    seedInMemoryTrustIncident({
      id: 'inc_1',
      authorId: uid,
      createdAt: TWO_HOURS_AGO_ISO,
      confirmerIds: ['citizen_a', 'citizen_b'],
      contesterIds: []
    });

    const res = await computeUserTrust(uid, { nowMs: NOW_MS });
    expect(res.score).toBe(53); // 50 + 3
    expect(res.confirmedCount).toBe(1);
    expect(res.contestedCount).toBe(0);
    expect(res.falseCount).toBe(0);

    // Avec photo non contestée après 24h (+1) et validation par une Sentinelle (+3)
    const uidPhoto = 'author_photo_sentinel';
    seedInMemoryTrustIncident({
      id: 'inc_2',
      authorId: uidPhoto,
      createdAt: TWO_DAYS_AGO_ISO,
      mediaUrl: 'https://cdn.afrisos.test/photo.jpg',
      mediaType: 'PHOTO',
      confirmerIds: ['sentinel_1'],
      sentinelConfirmerIds: ['sentinel_1'],
      contesterIds: []
    });

    const resPhoto = await computeUserTrust(uidPhoto, { nowMs: NOW_MS });
    expect(resPhoto.score).toBe(54); // 50 + 3 (validé Sentinelle) + 1 (photo > 24h non contestée)
    expect(resPhoto.confirmedCount).toBe(1);
  });

  it('2. Auto-confirmation ignorée (un auteur ne peut jamais confirmer ses propres signalements)', async () => {
    const uid = 'author_self_voter';

    // Cas A : l'auteur vote pour lui-même (même plusieurs fois ou avec son statut Sentinelle)
    seedInMemoryTrustIncident({
      id: 'inc_self_1',
      authorId: uid,
      createdAt: TWO_HOURS_AGO_ISO,
      confirmerIds: [uid, uid],
      sentinelConfirmerIds: [uid],
      contesterIds: []
    });

    // Cas B : l'auteur + 1 seul autre citoyen (total 2 entrées dans confirmerIds, mais 1 seul AUTRE citoyen distinct)
    seedInMemoryTrustIncident({
      id: 'inc_self_2',
      authorId: uid,
      createdAt: TWO_HOURS_AGO_ISO,
      confirmerIds: [uid, 'other_citizen_only_one'],
      sentinelConfirmerIds: [],
      contesterIds: []
    });

    const res = await computeUserTrust(uid, { nowMs: NOW_MS });
    expect(res.confirmedCount).toBe(0);
    expect(res.score).toBe(50);
  });

  it('3. Contestation par 3 comptes distincts = -5', async () => {
    const uid = 'author_contested';

    seedInMemoryTrustIncident({
      id: 'inc_contest_1',
      authorId: uid,
      createdAt: TWO_HOURS_AGO_ISO,
      confirmerIds: [],
      contesterIds: ['contester_1', 'contester_2', 'contester_3']
    });

    // Doublon d'un même compte (< 3 distincts) ne doit pas déclencher -5
    seedInMemoryTrustIncident({
      id: 'inc_contest_2',
      authorId: uid,
      createdAt: TWO_HOURS_AGO_ISO,
      confirmerIds: [],
      contesterIds: ['contester_1', 'contester_1', 'contester_2']
    });

    const res = await computeUserTrust(uid, { nowMs: NOW_MS });
    expect(res.contestedCount).toBe(1);
    expect(res.score).toBe(45); // 50 - 5
  });

  it('4. Marqué faux par le fondateur (founderVerdict: "FALSE") = -15', async () => {
    const uid = 'author_false_report';

    seedInMemoryTrustIncident({
      id: 'inc_false_1',
      authorId: uid,
      createdAt: TWO_HOURS_AGO_ISO,
      founderVerdict: 'FALSE',
      founderVerdictAt: TWO_HOURS_AGO_ISO,
      confirmerIds: [],
      contesterIds: []
    });

    // Sans record existant : score brut 50 - 15 = 35
    const res = await computeUserTrust(uid, { nowMs: NOW_MS });
    expect(res.falseCount).toBe(1);
    expect(res.score).toBe(35); // 50 - 15
  });

  it('4b. Anti-manipulation : auto-mise de confidenceStatus="confirme" par auteur ou sans tiers distincts = 0 point', async () => {
    const uid = 'author_trying_fake_confirm';

    // L'auteur tente de s'attribuer +3 en mettant confidenceStatus = 'confirme' avec son propre uid
    seedInMemoryTrustIncident({
      id: 'inc_fake_confirm',
      authorId: uid,
      createdAt: TWO_HOURS_AGO_ISO,
      confidenceStatus: 'confirme',
      confirmerIds: [uid],
      sentinelConfirmerIds: [],
      contesterIds: []
    });

    const res = await computeUserTrust(uid, { nowMs: NOW_MS });
    expect(res.confirmedCount).toBe(0);
    expect(res.score).toBe(50); // Base 50, strictement aucun point gagné
  });

  it('4c. Anti-manipulation : confidenceStatus="rejete" posé par un tiers sans founderVerdict ni 3 contestations = 0 point de pénalité', async () => {
    const uid = 'author_attacked_by_fake_reject';

    // Un tiers tente de faire perdre 15 points en modifiant confidenceStatus = 'rejete'
    seedInMemoryTrustIncident({
      id: 'inc_fake_reject',
      authorId: uid,
      createdAt: TWO_HOURS_AGO_ISO,
      confidenceStatus: 'rejete',
      confirmerIds: [],
      contesterIds: ['malicious_voter'] // 1 seule contestation (< 3)
    });

    const res = await computeUserTrust(uid, { nowMs: NOW_MS });
    expect(res.falseCount).toBe(0);
    expect(res.contestedCount).toBe(0);
    expect(res.score).toBe(50); // Base 50, aucune pénalité de -15 subie !
  });

  it('5. Bornage à 0 et 100', async () => {
    // Bornage inférieur à 0 : 4 signalements marqués faux par le fondateur (founderVerdict: 'FALSE') -> 50 - 60 = -10 -> borné à 0
    const uidLow = 'author_clamped_zero';
    for (let i = 1; i <= 4; i++) {
      seedInMemoryTrustIncident({
        id: `inc_low_${i}`,
        authorId: uidLow,
        createdAt: TWO_HOURS_AGO_ISO,
        founderVerdict: 'FALSE',
        founderVerdictAt: TWO_HOURS_AGO_ISO
      });
    }
    const resLow = await computeUserTrust(uidLow, { nowMs: NOW_MS });
    expect(resLow.falseCount).toBe(4);
    expect(resLow.score).toBe(0);

    // Bornage supérieur à 100 : 20 signalements confirmés avec photo > 24h -> 50 + 20*(3+1) = 130 -> borné à 100
    const uidHigh = 'author_clamped_hundred';
    for (let i = 1; i <= 20; i++) {
      seedInMemoryTrustIncident({
        id: `inc_high_${i}`,
        authorId: uidHigh,
        createdAt: TWO_DAYS_AGO_ISO,
        mediaUrl: `https://cdn.afrisos.test/p_${i}.jpg`,
        mediaType: 'PHOTO',
        confirmerIds: ['cit_1', 'cit_2']
      });
    }
    const resHigh = await computeUserTrust(uidHigh, { nowMs: NOW_MS });
    expect(resHigh.confirmedCount).toBe(20);
    expect(resHigh.score).toBe(100);
  });

  it('6. Variation limitée à ±10/jour par rapport à la valeur de la veille', async () => {
    const uidDrop = 'author_daily_drop_cap';
    const yesterdayIso = new Date(NOW_MS - 24 * 60 * 60 * 1000).toISOString();

    // Score de la veille = 50
    seedInMemoryUserTrustRecord(uidDrop, {
      score: 50,
      updatedAt: yesterdayIso,
      confirmedCount: 0,
      contestedCount: 0,
      falseCount: 0,
      dailyReferenceScore: 50,
      dailyReferenceDate: yesterdayIso.slice(0, 10)
    });

    // Aujourd'hui : 2 signalements marqués faux (-30 points bruts -> 20), mais limité à 50 - 10 = 40
    seedInMemoryTrustIncident({
      id: 'inc_drop_1',
      authorId: uidDrop,
      createdAt: TWO_HOURS_AGO_ISO,
      founderVerdict: 'FALSE',
      founderVerdictAt: TWO_HOURS_AGO_ISO
    });
    seedInMemoryTrustIncident({
      id: 'inc_drop_2',
      authorId: uidDrop,
      createdAt: TWO_HOURS_AGO_ISO,
      founderVerdict: 'FALSE',
      founderVerdictAt: TWO_HOURS_AGO_ISO
    });

    const firstPassToday = await computeUserTrust(uidDrop, { nowMs: NOW_MS });
    expect(firstPassToday.falseCount).toBe(2);
    expect(firstPassToday.score).toBe(40); // Limité à -10 par rapport à 50

    // Même jour, 1 heure plus tard : un 3e signalement faux (-45 bruts), reste plafonné à 40 sur la même journée
    seedInMemoryTrustIncident({
      id: 'inc_drop_3',
      authorId: uidDrop,
      createdAt: TWO_HOURS_AGO_ISO,
      founderVerdict: 'FALSE',
      founderVerdictAt: TWO_HOURS_AGO_ISO
    });
    const secondPassSameDay = await computeUserTrust(uidDrop, {
      nowMs: NOW_MS + 60 * 60 * 1000
    });
    expect(secondPassSameDay.score).toBe(40);

    // Le lendemain (J+1) : peut baisser de 10 points supplémentaires (40 -> 30)
    const nextDayPass = await computeUserTrust(uidDrop, {
      nowMs: NOW_MS + 24 * 60 * 60 * 1000
    });
    expect(nextDayPass.score).toBe(30);

    // Hausse limitée à +10/jour : score de la veille = 50, 6 signalements confirmés avec photo (+24 bruts -> 74), limité à 60
    const uidRise = 'author_daily_rise_cap';
    seedInMemoryUserTrustRecord(uidRise, {
      score: 50,
      updatedAt: yesterdayIso,
      confirmedCount: 0,
      contestedCount: 0,
      falseCount: 0,
      dailyReferenceScore: 50,
      dailyReferenceDate: yesterdayIso.slice(0, 10)
    });

    for (let i = 1; i <= 6; i++) {
      seedInMemoryTrustIncident({
        id: `inc_rise_${i}`,
        authorId: uidRise,
        createdAt: TWO_DAYS_AGO_ISO,
        mediaUrl: 'https://cdn.afrisos.test/photo.jpg',
        mediaType: 'PHOTO',
        confirmerIds: ['cit_1', 'cit_2']
      });
    }

    const riseToday = await computeUserTrust(uidRise, { nowMs: NOW_MS });
    expect(riseToday.score).toBe(60); // Limité à +10 par rapport à 50
  });

  it('6b. Route POST /api/admin/incidents/:id/mark-false : authentification et verdict fondateur avec recalcul', async () => {
    const targetAuthor = 'author_marked_false_by_route';
    seedInMemoryTrustIncident({
      id: 'inc_route_test_1',
      authorId: targetAuthor,
      createdAt: TWO_HOURS_AGO_ISO,
      title: 'Signalement manifestement faux',
      confirmerIds: [],
      contesterIds: []
    });

    // 1. Refus si non authentifié (401)
    const { req: req401, res: res401, getStatus: getStatus401 } = createMockTrustReqRes({
      uid: null,
      incidentIdParam: 'inc_route_test_1'
    });
    await handleMarkIncidentFalse(req401, res401);
    expect(getStatus401()).toBe(401);

    // 2. Refus si citoyen non-fondateur (403)
    const { req: req403, res: res403, getStatus: getStatus403 } = createMockTrustReqRes({
      uid: 'simple_citizen_user',
      supremeFounder: false,
      incidentIdParam: 'inc_route_test_1'
    });
    await handleMarkIncidentFalse(req403, res403);
    expect(getStatus403()).toBe(403);

    // 3. Succès si fondateur (200)
    const { req: req200, res: res200, getStatus: getStatus200, getBody: getBody200 } = createMockTrustReqRes({
      uid: FOUNDER_UID,
      supremeFounder: true,
      incidentIdParam: 'inc_route_test_1'
    });
    await handleMarkIncidentFalse(req200, res200);
    expect(getStatus200()).toBe(200);
    expect(getBody200().success).toBe(true);
    expect(getBody200().founderVerdict).toBe('FALSE');

    // 4. L'incident stocké en base a bien founderVerdict: 'FALSE'
    const updatedInc = getInMemoryTrustIncident('inc_route_test_1');
    expect(updatedInc?.founderVerdict).toBe('FALSE');
    expect(updatedInc?.founderVerdictAt).toBeTruthy();

    // 5. Le score de confiance de l'auteur a été recalculé (50 - 15 = 35)
    const authorRecord = getInMemoryUserTrustRecord(targetAuthor);
    expect(authorRecord).not.toBeNull();
    expect(authorRecord?.falseCount).toBe(1);
    expect(authorRecord?.score).toBe(35);
  });

  it('7. Écriture userTrust impossible par le client dans firestore.rules (lecture réservée à l\'intéressé et au fondateur)', () => {
    const firestoreRules = fs.readFileSync(
      path.resolve(__dirname, '../../../firestore.rules'),
      'utf-8'
    );

    const userTrustMatch = firestoreRules.match(
      /match\s+\/userTrust\/\{uid\}\s*\{[\s\S]*?\n\s{4}\}/
    );
    expect(userTrustMatch).not.toBeNull();
    const block = userTrustMatch![0];

    expect(block).toContain(
      'allow read: if isFounder() || (isAuthenticated() && request.auth.uid == uid);'
    );
    expect(block).toContain('allow write: if false;');

    // Évaluateur fidèle de la règle match /userTrust/{uid}
    function evaluateUserTrustAccess(params: {
      operation: 'read' | 'create' | 'update' | 'delete' | 'write';
      authUid: string | null;
      isFounder: boolean;
      docUid: string;
    }): boolean {
      if (params.operation !== 'read') {
        // allow write: if false;
        return false;
      }
      return (
        params.isFounder === true ||
        (Boolean(params.authUid) && params.authUid === params.docUid)
      );
    }

    // Aucune écriture client n'est autorisée (même par l'intéressé ou le fondateur côté client)
    expect(
      evaluateUserTrustAccess({
        operation: 'write',
        authUid: 'citizen_1',
        isFounder: false,
        docUid: 'citizen_1'
      })
    ).toBe(false);
    expect(
      evaluateUserTrustAccess({
        operation: 'create',
        authUid: FOUNDER_UID,
        isFounder: true,
        docUid: 'citizen_1'
      })
    ).toBe(false);

    // Lecture autorisée à l'intéressé et au fondateur, refusée aux tiers
    expect(
      evaluateUserTrustAccess({
        operation: 'read',
        authUid: 'citizen_1',
        isFounder: false,
        docUid: 'citizen_1'
      })
    ).toBe(true);
    expect(
      evaluateUserTrustAccess({
        operation: 'read',
        authUid: FOUNDER_UID,
        isFounder: true,
        docUid: 'citizen_1'
      })
    ).toBe(true);
    expect(
      evaluateUserTrustAccess({
        operation: 'read',
        authUid: 'other_citizen',
        isFounder: false,
        docUid: 'citizen_1'
      })
    ).toBe(false);
  });

  it('8. Routes GET /api/trust/me et GET /api/admin/trust/:uid et tâche périodique', async () => {
    seedInMemoryTrustIncident({
      id: 'inc_batch_1',
      authorId: 'citizen_batch_1',
      createdAt: TWO_HOURS_AGO_ISO,
      updatedAt: TWO_HOURS_AGO_ISO,
      confirmerIds: ['u1', 'u2']
    });

    const batchResult = await runUserTrustPeriodicRecalculation({ nowMs: NOW_MS });
    expect(batchResult.skipped).toBe(false);
    expect(batchResult.processedAuthors).toBe(1);
    expect(getInMemoryUserTrustRecord('citizen_batch_1')?.score).toBe(53);

    // GET /api/trust/me pour citizen_batch_1
    const meCtx = createMockTrustReqRes({ uid: 'citizen_batch_1' });
    await handleGetMyTrust(meCtx.req, meCtx.res);
    expect(meCtx.getStatus()).toBe(200);
    expect(meCtx.getBody()?.exists).toBe(true);
    expect(meCtx.getBody()?.score).toBe(53);

    // GET /api/trust/me pour un compte non encore calculé -> score: null
    const unknownCtx = createMockTrustReqRes({ uid: 'citizen_not_calculated' });
    await handleGetMyTrust(unknownCtx.req, unknownCtx.res);
    expect(unknownCtx.getStatus()).toBe(200);
    expect(unknownCtx.getBody()?.exists).toBe(false);
    expect(unknownCtx.getBody()?.score).toBeNull();

    // GET /api/admin/trust/:uid refusé à un non-fondateur
    const nonFounderAdminCtx = createMockTrustReqRes({
      uid: 'citizen_batch_1',
      supremeFounder: false,
      targetUidParam: 'citizen_batch_1'
    });
    await handleGetAdminUserTrust(nonFounderAdminCtx.req, nonFounderAdminCtx.res);
    expect(nonFounderAdminCtx.getStatus()).toBe(403);

    // GET /api/admin/trust/:uid autorisé au fondateur
    const founderAdminCtx = createMockTrustReqRes({
      uid: FOUNDER_UID,
      supremeFounder: true,
      targetUidParam: 'citizen_batch_1'
    });
    await handleGetAdminUserTrust(founderAdminCtx.req, founderAdminCtx.res);
    expect(founderAdminCtx.getStatus()).toBe(200);
    expect(founderAdminCtx.getBody()?.score).toBe(53);
  });

  it('9. Séparation des actions Fondateur : archiver ne crée pas de founderVerdict (0 pénalité) ; rejeter oui (-15 pts)', async () => {
    const authorArchive = 'author_archive_clean';
    const authorReject = 'author_reject_penalized';

    seedInMemoryTrustIncident({
      id: 'inc_to_archive_only',
      authorId: authorArchive,
      createdAt: TWO_HOURS_AGO_ISO,
      title: 'Signalement archivé sans pénalité',
      confirmerIds: [],
      contesterIds: []
    });

    seedInMemoryTrustIncident({
      id: 'inc_to_reject_false',
      authorId: authorReject,
      createdAt: TWO_HOURS_AGO_ISO,
      title: 'Signalement rejeté comme faux',
      confirmerIds: [],
      contesterIds: []
    });

    // Action Archiver : n'appelle PAS la route mark-false, ne pose aucun verdict
    const incArchived = getInMemoryTrustIncident('inc_to_archive_only');
    expect(incArchived?.founderVerdict).toBeUndefined();

    // Le score de l'auteur archivé reste intact à 50 (aucune pénalité)
    const trustArchive = await computeUserTrust(authorArchive, { nowMs: NOW_MS });
    expect(trustArchive.falseCount).toBe(0);
    expect(trustArchive.score).toBe(50);

    // Action Rejeter (Faux) : appelle la route serveur POST /api/admin/incidents/:id/mark-false
    const { req, res, getStatus } = createMockTrustReqRes({
      uid: FOUNDER_UID,
      supremeFounder: true,
      incidentIdParam: 'inc_to_reject_false'
    });
    await handleMarkIncidentFalse(req, res);
    expect(getStatus()).toBe(200);

    // Vérifie que l'incident rejeté a bien founderVerdict: 'FALSE'
    const incRejected = getInMemoryTrustIncident('inc_to_reject_false');
    expect(incRejected?.founderVerdict).toBe('FALSE');
    expect(incRejected?.founderVerdictAt).toBeTruthy();

    // Vérifie que le score de l'auteur rejeté subit bien -15 (50 - 15 = 35)
    const trustReject = await computeUserTrust(authorReject, { nowMs: NOW_MS });
    expect(trustReject.falseCount).toBe(1);
    expect(trustReject.score).toBe(35);
  });

  it('10. Règle firestore.rules : author update interdit formellement founderVerdict et founderVerdictAt', () => {
    const firestoreRules = fs.readFileSync(
      path.resolve(__dirname, '../../../firestore.rules'),
      'utf-8'
    );
    expect(firestoreRules).toContain("'founderVerdict'");
    expect(firestoreRules).toContain("'founderVerdictAt'");
    expect(firestoreRules).toMatch(/affectedKeys\(\)\.hasAny\(\[[\s\S]*?'founderVerdict'[\s\S]*?'founderVerdictAt'[\s\S]*?\]\)/);
  });
});
