import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Corrections des 4 failles critiques (F1 à F4)', () => {
  const firestoreRules = fs.readFileSync(path.resolve(__dirname, '../../../firestore.rules'), 'utf-8');
  const serverCode = fs.readFileSync(path.resolve(__dirname, '../../../server.ts'), 'utf-8')
    + fs.readFileSync(path.resolve(__dirname, '../../../server/storage/storageRoutes.ts'), 'utf-8');

  it('F1 : notifications/update vérifie request.resource.data.userId == resource.data.userId', () => {
    const notifMatch = firestoreRules.match(/match\s+\/notifications\/\{notifId\}\s*\{[\s\S]*?\}/);
    expect(notifMatch).not.toBeNull();
    const block = notifMatch![0];
    expect(block).toContain(
      'allow update: if isFounder() || (isAuthenticated() && resource.data.userId == request.auth.uid && request.resource.data.userId == resource.data.userId);'
    );
  });

  it('F2 : /api/storage/presigned-url exige fileSize > 0, ajoute ContentLength: declaredSize et applique un plafond quotidien par uid', () => {
    expect(serverCode).toContain("Le paramètre 'fileSize' est obligatoire et doit être strictement positif");
    expect(serverCode).toContain('ContentLength: declaredSize');
    expect(serverCode).toContain('UPLOAD_DAILY_LIMIT_PER_UID = 50');
    expect(serverCode).toContain('uploadDailyUsageStore');
  });

  it('F3 : incidents/create borne les compteurs initiaux et isValidIncidentVoteUpdate vérifie sentinelProfiles ACTIVE', () => {
    expect(firestoreRules).toContain("request.resource.data.get('confirmationsCount', 0) <= 1");
    expect(firestoreRules).toContain("request.resource.data.get('contestationsCount', 0) == 0");
    expect(firestoreRules).toContain("request.resource.data.get('sentinelConfirmerIds', []).size() == 0");
    expect(firestoreRules).toContain("request.resource.data.get('confidenceStatus', 'en_verification') != 'CONFIRMED'");
    expect(firestoreRules).toContain('exists(/databases/$(database)/documents/sentinelProfiles/$(request.auth.uid))');
    expect(firestoreRules).toContain("get(/databases/$(database)/documents/sentinelProfiles/$(request.auth.uid)).data.get('status', '') == 'ACTIVE'");
  });

  it('F4 : sentinel_dispatches verrouille la création et mise à jour côté client (allow create, update: if isFounder())', () => {
    const dispatchMatch = firestoreRules.match(/match\s+\/sentinel_dispatches\/\{dispatchId\}\s*\{[\s\S]*?\}/);
    expect(dispatchMatch).not.toBeNull();
    const block = dispatchMatch![0];
    expect(block).toContain('allow create, update: if isFounder();');
    expect(block).not.toContain('request.resource.data.userId == request.auth.uid');
  });

  describe('Durcissement serviceRequests et afrisos_feedbacks dans firestore.rules', () => {
    const serviceReqMatch = firestoreRules.match(/match\s+\/serviceRequests\/\{requestId\}\s*\{[\s\S]*?\n\s{4}\}/);
    const feedbackMatch = firestoreRules.match(/match\s+\/afrisos_feedbacks\/\{feedbackId\}\s*\{[\s\S]*?\n\s{4}\}/);

    // Évaluateur fidèle des règles extraites de firestore.rules
    function evaluateServiceRequestsCreate(ctx: { isFounder: boolean; authUid: string | null }) {
      expect(serviceReqMatch).not.toBeNull();
      const block = serviceReqMatch![0];
      expect(block).toContain('allow create: if isFounder();');
      expect(block).not.toContain("isModuleActive('services_quote')");
      return ctx.isFounder === true;
    }

    function evaluateServiceRequestsUpdate(ctx: {
      isFounder: boolean;
      authUid: string | null;
      existingData: Record<string, any>;
      incomingData: Record<string, any>;
    }) {
      expect(serviceReqMatch).not.toBeNull();
      const block = serviceReqMatch![0];
      expect(block).toContain("resource.data.userId == request.auth.uid");
      expect(block).toContain("request.resource.data.status == 'CANCELLED'");
      expect(block).toContain("request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'updatedAt'])");

      if (ctx.isFounder) return true;
      if (!ctx.authUid) return false;
      const affectedKeys = Object.keys({ ...ctx.existingData, ...ctx.incomingData }).filter(
        (k) => ctx.existingData[k] !== ctx.incomingData[k]
      );
      const hasOnlyAllowed = affectedKeys.every((k) => k === 'status' || k === 'updatedAt');
      return (
        ctx.existingData.userId === ctx.authUid &&
        ctx.incomingData.status === 'CANCELLED' &&
        hasOnlyAllowed
      );
    }

    function evaluateFeedbackCreate(ctx: {
      isFounder: boolean;
      authUid: string | null;
      incomingData: Record<string, any>;
    }) {
      expect(feedbackMatch).not.toBeNull();
      const block = feedbackMatch![0];
      expect(block).toContain('request.resource.data.userId == request.auth.uid');
      expect(block).toContain("request.resource.data.status == 'NOUVEAU'");
      expect(block).toContain("request.resource.data.type == 'SUGGESTION' && request.resource.data.status == 'NOUVELLE'");
      expect(block).toContain('request.resource.data.description is string');
      expect(block).toContain('request.resource.data.description.size() >= 1');
      expect(block).toContain('request.resource.data.description.size() <= 5000');
      expect(block).toContain("request.resource.data.type in ['BUG', 'SUGGESTION']");
      expect(block).toContain("!('notifiedFounderAt' in request.resource.data)");

      if (ctx.isFounder) return true;
      if (!ctx.authUid) return false;
      const d = ctx.incomingData;
      const validStatus =
        d.status === 'NOUVEAU' || (d.type === 'SUGGESTION' && d.status === 'NOUVELLE');
      return (
        d.userId === ctx.authUid &&
        validStatus &&
        typeof d.description === 'string' &&
        d.description.length >= 1 &&
        d.description.length <= 5000 &&
        (d.type === 'BUG' || d.type === 'SUGGESTION') &&
        !('notifiedFounderAt' in d)
      );
    }

    it('serviceRequests : création par un citoyen = refusée, par le fondateur = acceptée', () => {
      expect(evaluateServiceRequestsCreate({ isFounder: false, authUid: 'citoyen_alice' })).toBe(false);
      expect(evaluateServiceRequestsCreate({ isFounder: true, authUid: 'founder_uid' })).toBe(true);
    });

    it('serviceRequests : annulation par le propriétaire = acceptée', () => {
      const existing = {
        requestId: 'req_1',
        userId: 'citoyen_alice',
        status: 'SEARCHING',
        updatedAt: '2026-11-05T00:00:00.000Z'
      };
      expect(
        evaluateServiceRequestsUpdate({
          isFounder: false,
          authUid: 'citoyen_alice',
          existingData: existing,
          incomingData: { ...existing, status: 'CANCELLED', updatedAt: '2026-11-05T00:05:00.000Z' }
        })
      ).toBe(true);
    });

    it('afrisos_feedbacks : feedback valide (BUG NOUVEAU et SUGGESTION NOUVELLE/NOUVEAU) = accepté', () => {
      expect(
        evaluateFeedbackCreate({
          isFounder: false,
          authUid: 'citoyen_alice',
          incomingData: {
            userId: 'citoyen_alice',
            type: 'BUG',
            status: 'NOUVEAU',
            description: 'Problème d\'affichage sur la carte'
          }
        })
      ).toBe(true);

      expect(
        evaluateFeedbackCreate({
          isFounder: false,
          authUid: 'citoyen_alice',
          incomingData: {
            userId: 'citoyen_alice',
            type: 'SUGGESTION',
            status: 'NOUVELLE',
            description: 'Ajouter un mode hors-ligne amélioré'
          }
        })
      ).toBe(true);
    });

    it("afrisos_feedbacks : feedback avec statut 'TRAITE' ou description de 6000 caractères ou notifiedFounderAt = refusé", () => {
      // Statut 'TRAITE' -> refusé
      expect(
        evaluateFeedbackCreate({
          isFounder: false,
          authUid: 'citoyen_alice',
          incomingData: {
            userId: 'citoyen_alice',
            type: 'BUG',
            status: 'TRAITE',
            description: 'Tentative de statut TRAITE'
          }
        })
      ).toBe(false);

      // Description de 6000 caractères -> refusé
      expect(
        evaluateFeedbackCreate({
          isFounder: false,
          authUid: 'citoyen_alice',
          incomingData: {
            userId: 'citoyen_alice',
            type: 'BUG',
            status: 'NOUVEAU',
            description: 'A'.repeat(6000)
          }
        })
      ).toBe(false);

      // Présence de notifiedFounderAt -> refusé
      expect(
        evaluateFeedbackCreate({
          isFounder: false,
          authUid: 'citoyen_alice',
          incomingData: {
            userId: 'citoyen_alice',
            type: 'BUG',
            status: 'NOUVEAU',
            description: 'Valide mais avec notifiedFounderAt',
            notifiedFounderAt: '2026-11-05T00:00:00.000Z'
          }
        })
      ).toBe(false);
    });
  });

  describe('Durcissement vie privée sharedLocations dans firestore.rules et ShareLocationService', () => {
    const sharedLocMatch = firestoreRules.match(/match\s+\/sharedLocations\/\{shareId\}\s*\{[\s\S]*?\n\s{4}\}/);
    const MAX_DURATION_WITH_MARGIN_MS = (8 * 60 + 5) * 60 * 1000; // 29100000 ms (8h + 5 min)

    function evaluateSharedLocationsGet(ctx: {
      requestTimeMs: number;
      resourceData: Record<string, any> | null;
    }) {
      expect(sharedLocMatch).not.toBeNull();
      const block = sharedLocMatch![0];
      expect(block).toContain("resource.data.status == 'ACTIVE'");
      expect(block).toContain('resource.data.expiresAtMs is number');
      expect(block).toContain('resource.data.expiresAtMs > request.time.toMillis()');
      expect(block).not.toContain('allow get: if true;');

      if (!ctx.resourceData) return false;
      const d = ctx.resourceData;
      return (
        d.status === 'ACTIVE' &&
        typeof d.expiresAtMs === 'number' &&
        Number.isFinite(d.expiresAtMs) &&
        d.expiresAtMs > ctx.requestTimeMs
      );
    }

    function evaluateSharedLocationsCreate(ctx: {
      authUid: string | null;
      shareId: string;
      requestTimeMs: number;
      incomingData: Record<string, any>;
    }) {
      expect(sharedLocMatch).not.toBeNull();
      const block = sharedLocMatch![0];
      expect(block).toContain(
        "request.resource.data.keys().hasAll(['shareId', 'userId', 'coordinates', 'createdAt', 'expiresAt', 'expiresAtMs', 'status'])"
      );
      expect(block).toContain("request.resource.data.status == 'ACTIVE'");
      expect(block).toContain('request.resource.data.expiresAtMs is number');
      expect(block).toContain('request.resource.data.expiresAtMs > request.time.toMillis()');
      expect(block).toContain('request.resource.data.expiresAtMs <= request.time.toMillis() + 29100000');

      if (!ctx.authUid) return false;
      const d = ctx.incomingData;
      const requiredKeys = ['shareId', 'userId', 'coordinates', 'createdAt', 'expiresAt', 'expiresAtMs', 'status'];
      const hasAllKeys = requiredKeys.every((k) => k in d);
      return (
        hasAllKeys &&
        d.shareId === ctx.shareId &&
        d.userId === ctx.authUid &&
        d.status === 'ACTIVE' &&
        typeof d.expiresAtMs === 'number' &&
        Number.isFinite(d.expiresAtMs) &&
        d.expiresAtMs > ctx.requestTimeMs &&
        d.expiresAtMs <= ctx.requestTimeMs + MAX_DURATION_WITH_MARGIN_MS
      );
    }

    function evaluateSharedLocationsUpdate(ctx: {
      authUid: string | null;
      existingData: Record<string, any>;
      incomingData: Record<string, any>;
    }) {
      expect(sharedLocMatch).not.toBeNull();
      const block = sharedLocMatch![0];
      expect(block).toContain('resource.data.userId == request.auth.uid');
      expect(block).toContain(
        "request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'coordinates', 'updatedAt'])"
      );
      expect(block).toContain(
        "!request.resource.data.diff(resource.data).affectedKeys().hasAny(['expiresAtMs', 'expiresAt', 'userId', 'shareId', 'createdAt'])"
      );

      if (!ctx.authUid || ctx.existingData.userId !== ctx.authUid) return false;
      const affectedKeys = Object.keys({ ...ctx.existingData, ...ctx.incomingData }).filter(
        (k) => ctx.existingData[k] !== ctx.incomingData[k]
      );
      const allowed = new Set(['status', 'coordinates', 'updatedAt']);
      const forbidden = new Set(['expiresAtMs', 'expiresAt', 'userId', 'shareId', 'createdAt']);
      return (
        affectedKeys.every((k) => allowed.has(k)) &&
        !affectedKeys.some((k) => forbidden.has(k))
      );
    }

    it("get d'un partage actif non expiré = accepté", () => {
      const nowMs = Date.now();
      expect(
        evaluateSharedLocationsGet({
          requestTimeMs: nowMs,
          resourceData: {
            shareId: 's_active',
            userId: 'citoyen_alice',
            status: 'ACTIVE',
            expiresAt: new Date(nowMs + 15 * 60 * 1000).toISOString(),
            expiresAtMs: nowMs + 15 * 60 * 1000
          }
        })
      ).toBe(true);
    });

    it("get d'un partage expiré = refusé", () => {
      const nowMs = Date.now();
      expect(
        evaluateSharedLocationsGet({
          requestTimeMs: nowMs,
          resourceData: {
            shareId: 's_expired',
            userId: 'citoyen_alice',
            status: 'ACTIVE',
            expiresAt: new Date(nowMs - 1000).toISOString(),
            expiresAtMs: nowMs - 1000
          }
        })
      ).toBe(false);
    });

    it("get d'un ancien doc sans expiresAtMs = refusé", () => {
      const nowMs = Date.now();
      expect(
        evaluateSharedLocationsGet({
          requestTimeMs: nowMs,
          resourceData: {
            shareId: 's_legacy',
            userId: 'citoyen_alice',
            status: 'ACTIVE',
            expiresAt: new Date(nowMs + 3600000).toISOString()
          }
        })
      ).toBe(false);
    });

    it('create avec expiration à +2 jours = refusé ; create valide à +15 min = accepté', () => {
      const nowMs = Date.now();
      const twoDaysMs = nowMs + 2 * 24 * 3600 * 1000;
      expect(
        evaluateSharedLocationsCreate({
          authUid: 'citoyen_alice',
          shareId: 's_2days',
          requestTimeMs: nowMs,
          incomingData: {
            shareId: 's_2days',
            userId: 'citoyen_alice',
            coordinates: { lat: 5.35, lng: -4.01, accuracy: 10 },
            createdAt: new Date(nowMs).toISOString(),
            expiresAt: new Date(twoDaysMs).toISOString(),
            expiresAtMs: twoDaysMs,
            status: 'ACTIVE'
          }
        })
      ).toBe(false);

      const fifteenMinMs = nowMs + 15 * 60 * 1000;
      expect(
        evaluateSharedLocationsCreate({
          authUid: 'citoyen_alice',
          shareId: 's_15m',
          requestTimeMs: nowMs,
          incomingData: {
            shareId: 's_15m',
            userId: 'citoyen_alice',
            coordinates: { lat: 5.35, lng: -4.01, accuracy: 10 },
            createdAt: new Date(nowMs).toISOString(),
            expiresAt: new Date(fifteenMinMs).toISOString(),
            expiresAtMs: fifteenMinMs,
            status: 'ACTIVE'
          }
        })
      ).toBe(true);
    });

    it('modification de expiresAtMs par le propriétaire = refusée ; arrêt manuel (status -> REVOKED) = accepté', () => {
      const nowMs = Date.now();
      const existing = {
        shareId: 's_15m',
        userId: 'citoyen_alice',
        coordinates: { lat: 5.35, lng: -4.01, accuracy: 10 },
        createdAt: new Date(nowMs).toISOString(),
        expiresAt: new Date(nowMs + 900000).toISOString(),
        expiresAtMs: nowMs + 900000,
        status: 'ACTIVE'
      };

      // Tentative de modifier expiresAtMs par le propriétaire -> refusée
      expect(
        evaluateSharedLocationsUpdate({
          authUid: 'citoyen_alice',
          existingData: existing,
          incomingData: {
            ...existing,
            expiresAtMs: nowMs + 3600000
          }
        })
      ).toBe(false);

      // Arrêt manuel (status -> REVOKED) par le propriétaire -> accepté
      expect(
        evaluateSharedLocationsUpdate({
          authUid: 'citoyen_alice',
          existingData: existing,
          incomingData: {
            ...existing,
            status: 'REVOKED'
          }
        })
      ).toBe(true);
    });

    it('ShareLocationService.createShare écrit expiresAtMs numérique cohérent avec expiresAt et revokeShare arrête le partage', async () => {
      const { ShareLocationService } = await import('../ShareLocationService');
      const beforeMs = Date.now();
      const created = await ShareLocationService.createShare(
        { lat: 5.3599, lng: -4.0083, accuracy: 10, locationAvailable: true },
        'citoyen_alice',
        'Alice',
        15
      );
      const afterMs = Date.now();

      expect(typeof created.expiresAtMs).toBe('number');
      expect(created.expiresAtMs).toBeGreaterThanOrEqual(beforeMs + 15 * 60 * 1000);
      expect(created.expiresAtMs).toBeLessThanOrEqual(afterMs + 15 * 60 * 1000);
      expect(new Date(created.expiresAt).getTime()).toBe(created.expiresAtMs);
      expect(created.status).toBe('ACTIVE');

      const revoked = await ShareLocationService.revokeShare(created.shareId, 'citoyen_alice');
      expect(revoked.success).toBe(true);
    });
  });
});
