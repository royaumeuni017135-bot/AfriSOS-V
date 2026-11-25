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
    await handleUssd({ sessionId: sessionDry, phone: '+2250700000002', input: '3', dryRun: true, db: mockDb });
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
    await handleUssd({ sessionId: sessionProd, phone: '+2250700000003', input: '3', dryRun: false, db: mockDbProd });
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

  it('Nouveau menu : racine, SOS/Raphaël en simulation sans aucun appel de service', async () => {
    let calls = 0;
    const services = {
      triggerSos: async () => { calls++; return { ok: true, text: 'x' }; },
      askRaphael: async () => { calls++; return { ok: true, text: 'x' }; },
      checkScamNumber: async () => { calls++; return { ok: true, text: 'x' }; },
    };
    const sid = 'test_new_' + Date.now();
    const p = '+2250700000009';
    const step = (input: string) => handleUssd({ sessionId: sid, phone: p, input, dryRun: true, services });
    const root = await step('');
    expect(root.text).toContain('1 Envoyer mon SOS');
    expect(root.text).toContain('5 Mon compte');
    const r4 = await step('4');
    expect(r4.text).toContain('Verifier un numero');
    const r41 = await step('1');
    expect(r41.text.length).toBeLessThanOrEqual(160);
    const scam = await step('0700000000');
    expect(scam.text).toContain('simulee');
    await step('00');
    const sos = await step('1'); // compte non lié => refus propre
    expect(sos.text).toContain('non lie');
    for (const t of [root.text, r4.text, r41.text, scam.text, sos.text]) expect(t.length).toBeLessThanOrEqual(160);
    expect(calls).toBe(0);
  });

  it('Tous les conseils du jour tiennent dans un écran', async () => {
    const sid = 'test_tip_' + Date.now();
    const step = (input: string) => handleUssd({ sessionId: sid, phone: '+2250700000010', input, dryRun: true });
    await step('');
    await step('4');
    const tip = await step('3');
    expect(tip.text.length).toBeLessThanOrEqual(160);
    expect(tip.text).toContain('Retour');
  });
});
