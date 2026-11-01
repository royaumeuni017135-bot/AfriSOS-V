// @vitest-environment node
import { describe, it, expect, vi, afterAll } from 'vitest';
import fs from 'fs';
import path from 'path';
import type { Server } from 'http';

process.env.DISABLE_BACKGROUND_JOBS = 'true';
process.env.VERCEL = '1';

vi.mock('vite', () => ({
  createServer: vi.fn(),
}));

vi.mock('firebase-admin/app', () => ({
  initializeApp: vi.fn(),
  getApps: vi.fn(() => [{}]),
  cert: vi.fn((c) => c),
}));

const mockVerifyIdToken = vi.fn(async (token: string) => {
  if (token === 'citizen_token') {
    return {
      uid: 'citizen-uid-001',
      email: 'citoyen@example.com',
      email_verified: true,
      supremeFounder: false,
    };
  }
  if (token === 'founder_token') {
    return {
      uid: 'founder-uid-001',
      email: 'founder@example.com',
      email_verified: true,
      supremeFounder: true,
    };
  }
  throw new Error('Invalid token');
});

vi.mock('firebase-admin/auth', () => ({
  getAuth: vi.fn(() => ({
    verifyIdToken: mockVerifyIdToken,
  })),
}));

vi.mock('firebase-admin/firestore', () => ({
  getFirestore: vi.fn(() => null),
  FieldValue: {
    serverTimestamp: vi.fn(),
    increment: vi.fn(),
    delete: vi.fn(),
  },
  Timestamp: {
    now: vi.fn(),
    fromDate: vi.fn(),
  },
}));

describe('SÉCURITÉ : Suppression de POST /api/alerts/evaluate-incident (404) & Protection Fondateur sur trigger-proactive-alerts', () => {
  let serverInstance: Server | null = null;
  let port = 0;

  afterAll(async () => {
    if (serverInstance) {
      await new Promise<void>((resolve) => serverInstance!.close(() => resolve()));
      serverInstance = null;
    }
  });

  async function ensureServer(): Promise<number> {
    if (serverInstance && port > 0) return port;
    const { app } = await import('../../../server');
    await new Promise<void>((resolve) => {
      serverInstance = app.listen(0, '127.0.0.1', () => resolve());
    });
    const address = serverInstance!.address();
    port = typeof address === 'object' && address ? address.port : 0;
    return port;
  }

  it('POST /api/alerts/evaluate-incident répond 404 sur l’application Express', async () => {
    const activePort = await ensureServer();
    expect(activePort).toBeGreaterThan(0);

    const response = await fetch(`http://127.0.0.1:${activePort}/api/alerts/evaluate-incident`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer citizen_token',
      },
      body: JSON.stringify({ incidentId: 'inc_2026_test_001' }),
    });

    expect(response.status).toBe(404);
  });

  it('le fichier server/alertEvaluation.ts est supprimé et server.ts ne contient aucun enregistrement evaluate-incident', () => {
    const alertEvaluationPath = path.resolve(process.cwd(), 'server/alertEvaluation.ts');
    expect(fs.existsSync(alertEvaluationPath)).toBe(false);

    const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
    expect(serverSource).not.toContain('evaluate-incident');
    expect(serverSource).not.toContain('alertEvaluation');
  });

  it('POST /api/admin/workers/trigger-proactive-alerts refuse un citoyen authentifié (403) et autorise un fondateur (200)', async () => {
    const activePort = await ensureServer();

    const citizenRes = await fetch(`http://127.0.0.1:${activePort}/api/admin/workers/trigger-proactive-alerts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer citizen_token',
      },
    });
    expect(citizenRes.status).toBe(403);

    const founderRes = await fetch(`http://127.0.0.1:${activePort}/api/admin/workers/trigger-proactive-alerts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer founder_token',
      },
    });
    expect(founderRes.status).toBe(200);
    const founderBody = await founderRes.json();
    expect(founderBody.success).toBe(true);
  });
});

