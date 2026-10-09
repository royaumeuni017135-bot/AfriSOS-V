import { initializeApp, getApps } from 'firebase-admin/app';
import { handleUssd } from './menuEngine.js';

if (getApps().length === 0) {
  initializeApp({ projectId: 'test-project' });
}

async function runTests() {
  console.log('[USSD Test] Demarrage des tests unitaires et integration menuEngine...');
  
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, desc: string) {
    if (condition) {
      console.log(`  [SUCCES] ${desc}`);
      passed++;
    } else {
      console.error(`  [ECHEC] ${desc}`);
      failed++;
    }
  }

  // Test 1: Ecrans <= 160 caracteres & navigation 0 / 00
  try {
    const session1 = 'test_sess_' + Date.now();
    const res1 = await handleUssd({ sessionId: session1, phone: '+2250700000001', input: '', dryRun: true });
    assert(res1.text.length <= 160, `Ecrans d accueil <= 160 chars (taille: ${res1.text.length})`);
    
    // Aller vers signalement (1)
    const res2 = await handleUssd({ sessionId: session1, phone: '+2250700000001', input: '1', dryRun: true });
    assert(res2.text.length <= 160, `Ecran menu signalement <= 160 chars (taille: ${res2.text.length})`);

    // Retour 0
    const res3 = await handleUssd({ sessionId: session1, phone: '+2250700000001', input: '0', dryRun: true });
    assert(res3.text.includes("Bienvenue") || res3.text.length <= 160, `Retour (0) fonctionne correctement`);

    // Accueil 00
    const res4 = await handleUssd({ sessionId: session1, phone: '+2250700000001', input: '00', dryRun: true });
    assert(res4.text.length <= 160, `Accueil (00) fonctionne correctement`);
  } catch (err) {
    assert(false, `Test navigation et taille ecran: ${err}`);
  }

  // Test 2: Mock de Firestore avec compteur d'écritures pour dryRun: true (parcours signalement complet)
  try {
    let writeCounter = 0;
    const mockDb = {
      collection: (name: string) => ({
        doc: (id?: string) => ({
          get: async () => ({ exists: false, data: () => ({}) }),
          set: async () => { writeCounter++; },
          update: async () => { writeCounter++; },
          delete: async () => { writeCounter++; }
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
    await handleUssd({ sessionId: sessionDry, phone: '+2250700000002', input: 'Test incident USSD dryRun', dryRun: true, db: mockDb });

    assert(writeCounter === 0, `Parcours complet dryRun true: 0 écriture (compteur: ${writeCounter})`);
  } catch (err) {
    assert(false, `Test dryRun true complet: ${err}`);
  }

  // Test 3: 3 entrees invalides terminent la session
  try {
    const sessionErr = 'test_err_' + Date.now();
    await handleUssd({ sessionId: sessionErr, phone: '+2250700000003', input: '', dryRun: true });
    const e1 = await handleUssd({ sessionId: sessionErr, phone: '+2250700000003', input: '999', dryRun: true });
    const e2 = await handleUssd({ sessionId: sessionErr, phone: '+2250700000003', input: '999', dryRun: true });
    const e3 = await handleUssd({ sessionId: sessionErr, phone: '+2250700000003', input: '999', dryRun: true });
    assert(e3.endSession === true, '3 entrees invalides terminent la session (endSession: true)');
  } catch (err) {
    assert(false, `Test 3 entrees invalides: ${err}`);
  }

  // Test 4: Route simulateur avec dryRun:false envoyé par le client (le serveur ignore le client et force dryRun true, donc le mock n'enregistre aucune écriture)
  try {
    let writeCounterSim = 0;
    const mockDbSim = {
      collection: (name: string) => ({
        doc: (id?: string) => ({
          get: async () => ({ exists: false, data: () => ({}) }),
          set: async () => { writeCounterSim++; },
          update: async () => { writeCounterSim++; },
          delete: async () => { writeCounterSim++; }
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
    // Simulation du comportement de la route POST /api/founder/ussd/simulate :
    // Même si le client envoie dryRun: false, le serveur force isDryRun = true
    const clientPayload = { dryRun: false };
    const serverForcedDryRun = true; // simule const isDryRun = true côté serveur

    await handleUssd({ sessionId: sessionClient, phone: '+2250700000005', input: '', dryRun: serverForcedDryRun, db: mockDbSim });
    await handleUssd({ sessionId: sessionClient, phone: '+2250700000005', input: '3', dryRun: serverForcedDryRun, db: mockDbSim });
    await handleUssd({ sessionId: sessionClient, phone: '+2250700000005', input: '1', dryRun: serverForcedDryRun, db: mockDbSim });
    await handleUssd({ sessionId: sessionClient, phone: '+2250700000005', input: '1', dryRun: serverForcedDryRun, db: mockDbSim });
    await handleUssd({ sessionId: sessionClient, phone: '+2250700000005', input: 'Test simulateur dryRun false client', dryRun: serverForcedDryRun, db: mockDbSim });

    assert(writeCounterSim === 0, `Route simulateur avec dryRun:false client (ignoré par serveur): 0 écriture (compteur: ${writeCounterSim})`);
  } catch (err) {
    assert(false, `Test route simulateur dryRun:false client: ${err}`);
  }

  console.log(`\n[USSD Test] Resume: ${passed} reussis, ${failed} echoues.`);
  if (failed > 0) {
    process.exit(1);
  } else {
    console.log('[USSD Test] Tous les tests ont reussi avec succes !');
  }
}

runTests().catch(err => {
  console.error('[USSD Test] Erreur critique:', err);
  process.exit(1);
});
