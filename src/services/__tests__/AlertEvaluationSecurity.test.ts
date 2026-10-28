import { describe, it, expect, beforeEach, vi } from 'vitest';
import { handleEvaluateIncidentRequest, clearAlertEvalRateLimits } from '../../../server/alertEvaluation';

describe('SÉCURITÉ : Évaluation des incidents et création d\'alertes (POST /api/alerts/evaluate-incident)', () => {
  let mockAuth: any;
  let mockDb: any;
  let firestoreData: Record<string, any>;
  let alertsData: Record<string, any>;

  const authorUid = 'user_author_123';
  const attackerUid = 'user_attacker_999';
  const validIncidentId = 'inc_2026_test_001';

  beforeEach(() => {
    clearAlertEvalRateLimits();

    firestoreData = {
      [validIncidentId]: {
        id: validIncidentId,
        authorId: authorUid,
        title: 'Accident grave carrefour',
        description: 'Collision deux véhicules',
        type: 'accident',
        severity: 'critique',
        createdAt: '2026-10-28T12:00:00.000Z',
        location: {
          lat: 5.3601,
          lng: -4.0083,
          city: 'Abidjan',
          district: 'Cocody',
          addressName: 'Carrefour Duncan'
        }
      }
    };

    alertsData = {};

    mockAuth = {
      verifyIdToken: vi.fn(async (token: string) => {
        if (token === 'valid_token_author') {
          return { uid: authorUid, email: 'author@afrisos.org' };
        }
        if (token === 'valid_token_attacker') {
          return { uid: attackerUid, email: 'attacker@evil.org' };
        }
        throw new Error('Firebase ID token has expired or is invalid.');
      })
    };

    mockDb = {
      collection: (col: string) => ({
        doc: (docId: string) => ({
          get: async () => {
            if (col === 'incidents' && firestoreData[docId]) {
              return { exists: true, data: () => firestoreData[docId] };
            }
            return { exists: false, data: () => null };
          },
          set: async (payload: any, options?: any) => {
            if (col === 'alerts') {
              alertsData[docId] = { ...(alertsData[docId] || {}), ...payload };
            }
            return Promise.resolve();
          }
        })
      })
    };
  });

  function createMockResponse() {
    const res: any = {
      statusCode: 200,
      jsonBody: null,
      status: vi.fn(function (code: number) {
        res.statusCode = code;
        return res;
      }),
      json: vi.fn(function (body: any) {
        res.jsonBody = body;
        return res;
      })
    };
    return res;
  }

  it('1. Test sans jeton = 401', async () => {
    const req = {
      headers: {},
      body: { incidentId: validIncidentId }
    };
    const res = createMockResponse();

    await handleEvaluateIncidentRequest(req as any, res as any, { auth: mockAuth, db: mockDb });

    expect(res.statusCode).toBe(401);
    expect(res.jsonBody.success).toBe(false);
    expect(res.jsonBody.error).toMatch(/Jeton d'authentification manquant/i);
    expect(Object.keys(alertsData).length).toBe(0);
  });

  it('2. Test jeton invalide ou expiré = 401', async () => {
    const req = {
      headers: { authorization: 'Bearer invalid_or_expired_token' },
      body: { incidentId: validIncidentId }
    };
    const res = createMockResponse();

    await handleEvaluateIncidentRequest(req as any, res as any, { auth: mockAuth, db: mockDb });

    expect(res.statusCode).toBe(401);
    expect(res.jsonBody.success).toBe(false);
    expect(res.jsonBody.error).toMatch(/Jeton d'authentification invalide ou expiré/i);
  });

  it('3. Test jeton d\'un autre utilisateur = 403 (usurpation bloquée)', async () => {
    const req = {
      headers: { authorization: 'Bearer valid_token_attacker' },
      body: { incidentId: validIncidentId }
    };
    const res = createMockResponse();

    await handleEvaluateIncidentRequest(req as any, res as any, { auth: mockAuth, db: mockDb });

    expect(res.statusCode).toBe(403);
    expect(res.jsonBody.success).toBe(false);
    expect(res.jsonBody.error).toMatch(/Accès refusé : vous n'êtes pas l'auteur/i);
    expect(Object.keys(alertsData).length).toBe(0);
  });

  it('4. Test objet alert forgé = refusé (400) - Seul incidentId est accepté', async () => {
    // Cas 4a : Le client envoie directement un objet { alert: { ... } } forgé
    const reqForgedAlert = {
      headers: { authorization: 'Bearer valid_token_author' },
      body: {
        alert: {
          alertId: 'alert_forged_fake',
          severity: 'critique',
          status: 'ACTIVE',
          title: 'Fausse alerte injectée par client malveillant'
        }
      }
    };
    const res1 = createMockResponse();

    await handleEvaluateIncidentRequest(reqForgedAlert as any, res1 as any, { auth: mockAuth, db: mockDb });

    expect(res1.statusCode).toBe(400);
    expect(res1.jsonBody.success).toBe(false);
    expect(res1.jsonBody.error).toContain("Champs non autorisés détectés : [alert]");
    expect(Object.keys(alertsData).length).toBe(0);

    // Cas 4b : Le client essaie d'envoyer incidentId avec des champs supplémentaires forgés
    const reqForgedExtra = {
      headers: { authorization: 'Bearer valid_token_author' },
      body: {
        incidentId: validIncidentId,
        customSeverity: 'critique_extreme',
        bypassSecurity: true
      }
    };
    const res2 = createMockResponse();

    await handleEvaluateIncidentRequest(reqForgedExtra as any, res2 as any, { auth: mockAuth, db: mockDb });

    expect(res2.statusCode).toBe(400);
    expect(res2.jsonBody.success).toBe(false);
    expect(res2.jsonBody.error).toContain("Champs non autorisés détectés");
    expect(Object.keys(alertsData).length).toBe(0);
  });

  it('5. Test incidentId valide et auteur authentifié = alerte créée (200) avec recalcul serveur', async () => {
    const req = {
      headers: { authorization: 'Bearer valid_token_author' },
      body: { incidentId: validIncidentId }
    };
    const res = createMockResponse();

    await handleEvaluateIncidentRequest(req as any, res as any, { auth: mockAuth, db: mockDb });

    expect(res.statusCode).toBe(200);
    expect(res.jsonBody.success).toBe(true);
    expect(res.jsonBody.alertId).toBe(`alert_${validIncidentId}`);

    // Vérification de l'alerte recalculée et stockée côté serveur
    const storedAlert = alertsData[`alert_${validIncidentId}`];
    expect(storedAlert).toBeDefined();
    expect(storedAlert.alertId).toBe(`alert_${validIncidentId}`);
    expect(storedAlert.createdBy).toBe(authorUid);
    expect(storedAlert.severity).toBe('critique');
    expect(storedAlert.status).toBe('ACTIVE');
    expect(storedAlert.riskScore).toBe(90);
    expect(storedAlert.sourceEventIds).toEqual([validIncidentId]);
    expect(storedAlert.location.city).toBe('Abidjan');
    expect(storedAlert.location.district).toBe('Cocody');
  });

  it('6. Test limite de débit par utilisateur = 429 après 5 requêtes en 1 minute', async () => {
    const req = {
      headers: { authorization: 'Bearer valid_token_author' },
      body: { incidentId: validIncidentId }
    };

    // 5 premières requêtes autorisées
    for (let i = 0; i < 5; i++) {
      const res = createMockResponse();
      await handleEvaluateIncidentRequest(req as any, res as any, { auth: mockAuth, db: mockDb });
      expect(res.statusCode).toBe(200);
    }

    // 6ème requête : 429 Rate Limit
    const resBlocked = createMockResponse();
    await handleEvaluateIncidentRequest(req as any, resBlocked as any, { auth: mockAuth, db: mockDb });
    expect(resBlocked.statusCode).toBe(429);
    expect(resBlocked.jsonBody.success).toBe(false);
    expect(resBlocked.jsonBody.error).toMatch(/Trop de requêtes/i);
  });
});
