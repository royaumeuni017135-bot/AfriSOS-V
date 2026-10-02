import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import * as fs from 'fs';
import * as path from 'path';

async function runTests() {
  console.log("====================================================");
  console.log("   AFRISOS - SUITE DE TEST FIRESTORE SECURITY RULES ");
  console.log("====================================================\n");

  const rulesPath = path.join(process.cwd(), 'firestore.rules');
  if (!fs.existsSync(rulesPath)) {
    console.error("❌ Fichier firestore.rules introuvable. Exécution interrompue.");
    process.exit(1);
  }

  const rules = fs.readFileSync(rulesPath, 'utf8');
  
  let testEnv;
  try {
    testEnv = await initializeTestEnvironment({
      projectId: "afrisos-security-test",
      firestore: {
        rules,
        host: "localhost",
        port: 8080
      }
    });
  } catch (err: any) {
    console.error("❌ Impossible d'initialiser l'environnement de test rules.");
    console.error("   Avez-vous démarré l'émulateur avec: npx firebase emulators:start --only firestore ?");
    console.error("   Erreur détaillée:", err?.message || err);
    process.exit(1);
  }

  const aliceId = "citoyen_alice";
  const bobId = "citoyen_bob";

  // Contextes de test
  const aliceContext = testEnv.authenticatedContext(aliceId);
  const bobContext = testEnv.authenticatedContext(bobId);

  const dbAlice = aliceContext.firestore();
  const dbBob = bobContext.firestore();

  let passedCount = 0;
  let failedCount = 0;

  async function runTestCase(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      console.log(`✅ [SUCCÈS] ${name}`);
      passedCount++;
    } catch (err: any) {
      console.error(`❌ [ÉCHEC] ${name}`);
      console.error(`   Raison: ${err?.message || err}\n`);
      failedCount++;
    }
  }

  // NETTOYAGE PRÉALABLE
  await testEnv.clearFirestore();

  // Test Case 1: Créer son propre sosAlert (OK)
  await runTestCase("Un utilisateur connecté peut créer son propre document SOS (avec son uid)", async () => {
    const sosRef = dbAlice.collection("sosAlerts").doc("sos_alice");
    await assertSucceeds(sosRef.set({
      id: "sos_alice",
      userId: aliceId,
      status: "ACTIVE",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }));
  });

  // Test Case 2: Lire le sosAlert d'un autre utilisateur (Refusé)
  await runTestCase("Un utilisateur ne peut pas lire le document SOS d'un autre utilisateur", async () => {
    const sosRefBob = dbBob.collection("sosAlerts").doc("sos_alice");
    await assertFails(sosRefBob.get());
  });

  // Test Case 3: Écrire sur creditAccounts (Refusé)
  await runTestCase("Un utilisateur ne peut pas écrire/modifier son propre compte creditAccounts", async () => {
    const creditRef = dbAlice.collection("creditAccounts").doc(aliceId);
    await assertFails(creditRef.set({
      userId: aliceId,
      availableCredits: 999999,
      heldCredits: 0,
      currency: "XOF",
      updatedAt: new Date().toISOString()
    }));
  });

  // Test Case 4: Définir un rôle privilégié à la création de son utilisateur (Refusé)
  await runTestCase("Un utilisateur ne peut pas s'auto-attribuer un rôle lors de la création de son profil", async () => {
    const userRef = dbAlice.collection("users").doc(aliceId);
    await assertFails(userRef.set({
      uid: aliceId,
      email: "alice@afrisos.org",
      role: "SUPER_FOUNDER" // Tentative d'élévation de privilèges
    }));
  });

  // Test Case 5: Créer son profil de citoyen normal sans role (OK)
  await runTestCase("Un utilisateur peut créer son profil de citoyen standard sans champs sensibles", async () => {
    const userRef = dbAlice.collection("users").doc(aliceId);
    await assertSucceeds(userRef.set({
      uid: aliceId,
      email: "alice@afrisos.org",
      displayName: "Alice Citizen"
    }));
  });

  console.log("\n====================================================");
  console.log(`📊 BILAN DES TESTS : ${passedCount} Réussis, ${failedCount} Échoués`);
  console.log("====================================================\n");

  await testEnv.cleanup();
}

runTests().catch(err => {
  console.error("Une erreur critique est survenue lors de l'exécution des tests:", err);
});
