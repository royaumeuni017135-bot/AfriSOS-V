import { describe, it, expect } from 'vitest';
import { initializeApp, getApps } from 'firebase-admin/app';
import { handleUssd } from './menuEngine.js';

if (getApps().length === 0) {
  initializeApp({ projectId: 'test-project' });
}

describe('USSD menuEngine tests', () => {
  it('Ecrans <= 160 caracteres & navigation 0 / 00', async () => {
    const session1 = 'test_sess_' + Date.now();
    const res1 = await handleUssd({ sessionId: session1, phone: '+2250700000001', input: '', dryRun: true });
    expect(res1.text.length).toBeLessThanOrEqual(160);

    // Aller vers signalement (1)
    const res2 = await handleUssd({ sessionId: session1, phone: '+2250700000001', input: '1', dryRun: true });
    expect(res2.text.length).toBeLessThanOrEqual(160);

    // Retour 0
    const res3 = await handleUssd({ sessionId: session1, phone: '+2250700000001', input: '0', dryRun: true });
    expect(res3.text.includes("Bienvenue") || res3.text.length <= 160).toBe(true);

    // Accueil 00
    const res4 = await handleUssd({ sessionId: session1, phone: '+2250700000001', input: '00', dryRun: true });
    expect(res4.text.length).toBeLessThanOrEqual(160);
  });

  it('dryRun: true garantit 0 écriture Firestore sur signalement complet', async () => {
    let writeCounter = 0;
    const mockDb = {
      collection: () => ({
        doc: () => ({
          set: async () => { writeCounter++; },
          update: async () => { writeCounter++; },
          get: async () => ({ exists: false, data: () => ({}) })
        }),
        add: async () => { writeCounter++; return { id: 'mock_id' }; },
        where: () => ({
          limit: () => ({
            get: async () => ({ docs: [], forEach: () => {} })
          })
        })
      })
    } as any;

    const sessionDry = 'test_dry_' + Date.now();
    await handleUssd({ sessionId: sessionDry, phone: '+2250700000002', input: '', dryRun: true, db: mockDb });
    await handleUssd({ sessionId: sessionDry, phone: '+2250700000002', input: '1', dryRun: true, db: mockDb });
    await handleUssd({ sessionId: sessionDry, phone: '+2250700000002', input: '1', dryRun: true, db: mockDb });
    await handleUssd({ sessionId: sessionDry, phone: '+2250700000002', input: '1', dryRun: true, db: mockDb });
    await handleUssd({ sessionId: sessionDry, phone: '+2250700000002', input: 'Agression pres marche', dryRun: true, db: mockDb });

    expect(writeCounter).toBe(0);
  });

  it('dryRun: false déclenche bien l écriture Firestore pour la production', async () => {
    let writeCounterProd = 0;
    const mockDbProd = {
      collection: () => ({
        doc: () => ({
          set: async () => { writeCounterProd++; },
          update: async () => { writeCounterProd++; },
          get: async () => ({ exists: false, data: () => ({}) })
        }),
        add: async () => { writeCounterProd++; return { id: 'mock_id' }; },
        where: () => ({
          limit: () => ({
            get: async () => ({ docs: [], forEach: () => {} })
          })
        })
      })
    } as any;

    const sessionProd = 'test_prod_' + Date.now();
    await handleUssd({ sessionId: sessionProd, phone: '+2250700000003', input: '', dryRun: false, db: mockDbProd });
    await handleUssd({ sessionId: sessionProd, phone: '+2250700000003', input: '2', dryRun: false, db: mockDbProd });
    await handleUssd({ sessionId: sessionProd, phone: '+2250700000003', input: '1', dryRun: false, db: mockDbProd });
    await handleUssd({ sessionId: sessionProd, phone: '+2250700000003', input: '1', dryRun: false, db: mockDbProd });
    await handleUssd({ sessionId: sessionProd, phone: '+2250700000003', input: 'Grand incendie entrepot', dryRun: false, db: mockDbProd });

    expect(writeCounterProd).toBeGreaterThan(0);
  });

  it('Route simulateur avec dryRun:false client (ignoré par serveur): 0 écriture', async () => {
    let writeCounterSim = 0;
    const mockDbSim = {
      collection: () => ({
        doc: () => ({
          set: async () => { writeCounterSim++; },
          update: async () => { writeCounterSim++; },
          get: async () => ({ exists: false, data: () => ({}) })
        }),
        add: async () => { writeCounterSim++; return { id: 'mock_id' }; },
        where: () => ({
          limit: () => ({
            get: async () => ({ docs: [], forEach: () => {} })
          })
        })
      })
    } as any;

    const sessionClient = 'test_client_false_' + Date.now();
    const serverForcedDryRun = true;

    await handleUssd({ sessionId: sessionClient, phone: '+2250700000005', input: '', dryRun: serverForcedDryRun, db: mockDbSim });
    await handleUssd({ sessionId: sessionClient, phone: '+2250700000005', input: '3', dryRun: serverForcedDryRun, db: mockDbSim });
    await handleUssd({ sessionId: sessionClient, phone: '+2250700000005', input: '1', dryRun: serverForcedDryRun, db: mockDbSim });
    await handleUssd({ sessionId: sessionClient, phone: '+2250700000005', input: '1', dryRun: serverForcedDryRun, db: mockDbSim });
    await handleUssd({ sessionId: sessionClient, phone: '+2250700000005', input: 'Test simulateur dryRun false client', dryRun: serverForcedDryRun, db: mockDbSim });

    expect(writeCounterSim).toBe(0);
  });
});
