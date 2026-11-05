import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Corrections des 4 failles critiques (F1 à F4)', () => {
  const firestoreRules = fs.readFileSync(path.resolve(__dirname, '../../../firestore.rules'), 'utf-8');
  const serverCode = fs.readFileSync(path.resolve(__dirname, '../../../server.ts'), 'utf-8');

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
});
