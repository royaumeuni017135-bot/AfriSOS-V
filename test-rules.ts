import { initializeTestEnvironment, assertSucceeds, assertFails, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import * as fs from 'fs';
import * as path from 'path';

async function runTests() {
  console.log("==================================================================");
  console.log("   AFRISOS - SUITE DE TESTS COMPLÈTE FIRESTORE SECURITY RULES     ");
  console.log("==================================================================\n");

  const rulesPath = path.join(process.cwd(), 'firestore.rules');
  if (!fs.existsSync(rulesPath)) {
    console.error("❌ Fichier firestore.rules introuvable. Exécution interrompue.");
    process.exit(1);
  }
  const rules = fs.readFileSync(rulesPath, 'utf8');

  let testEnv: RulesTestEnvironment;
  try {
    testEnv = await initializeTestEnvironment({
      projectId: "afrisos-security-test",
      firestore: {
        rules,
        host: "127.0.0.1",
        port: 8088
      }
    });
  } catch (err: any) {
    console.error("❌ Impossible d'initialiser l'environnement de test rules.");
    console.error("   Erreur détaillée:", err?.message || err);
    process.exit(1);
  }

  const aliceId = "citoyen_alice";
  const bobId = "citoyen_bob";
  const founderUid = "fondateur_sylvester_uid";

  // Contextes de test
  const aliceContext = testEnv.authenticatedContext(aliceId);
  const bobContext = testEnv.authenticatedContext(bobId);
  // Contexte Fondateur : aucun custom claim dans le token, reproduction de la vraie fonction isFounder()
  const founderContext = testEnv.authenticatedContext(founderUid);
  const unauthContext = testEnv.unauthenticatedContext();

  const dbAlice = aliceContext.firestore();
  const dbBob = bobContext.firestore();
  const dbFounder = founderContext.firestore();
  const dbUnauth = unauthContext.firestore();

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

  // NETTOYAGE PRÉALABLE & SEEDING SOUVERAIN
  await testEnv.clearFirestore();

  // Initialisation du Fondateur réel dans la collection /users/{uid} (isFounder() lit get(/users/$(request.auth.uid)).data.role)
  await testEnv.withSecurityRulesDisabled(async (adminCtx) => {
    const adminDb = adminCtx.firestore();
    await adminDb.collection("users").doc(founderUid).set({
      uid: founderUid,
      email: "founder@afrisos.online",
      role: "FOUNDER",
      displayName: "Fondateur Suprême"
    });
  });

  // CAS 1 : VOTER POUR UN AUTRE (REFUSÉ) VS VOTER POUR SOI-MÊME (AUTORISÉ)
  // Préparation de l'incident via bypass administrateur
  await testEnv.withSecurityRulesDisabled(async (adminCtx) => {
    const adminDb = adminCtx.firestore();
    await adminDb.collection("incidents").doc("incident_test_1").set({
      id: "incident_test_1",
      userId: aliceId,
      confirmerIds: [],
      contesterIds: [],
      sentinelConfirmerIds: [],
      confirmationsCount: 0,
      contestsCount: 0,
      status: "CONFIRMED",
      createdAt: new Date().toISOString()
    });
  });

  await runTestCase("CAS 1a : Bob tente d'ajouter Alice dans les confirmateurs de l'incident (Refusé)", async () => {
    const incidentRef = dbBob.collection("incidents").doc("incident_test_1");
    await assertFails(incidentRef.update({
      confirmerIds: [aliceId], // Falsification : Bob ajoute l'ID d'Alice au lieu du sien
      confirmationsCount: 1,
      updatedAt: new Date().toISOString()
    }));
  });

  await runTestCase("CAS 1b : Bob vote pour lui-même en s'ajoutant dans confirmerIds (Autorisé)", async () => {
    const incidentRef = dbBob.collection("incidents").doc("incident_test_1");
    await assertSucceeds(incidentRef.update({
      confirmerIds: [bobId], // Vote légitime avec son propre UID
      confirmationsCount: 1,
      updatedAt: new Date().toISOString()
    }));
  });

  // CAS 2 : LIRE ALERTAUDITS EN NON-FONDATEUR (REFUSÉ) VS FONDATEUR RÉEL (AUTORISÉ)
  await testEnv.withSecurityRulesDisabled(async (adminCtx) => {
    const adminDb = adminCtx.firestore();
    await adminDb.collection("alertAudits").doc("audit_sos_123").set({
      id: "audit_sos_123",
      sosId: "sos_123",
      userId: aliceId,
      channel: "PUSH",
      status: "SENT",
      timestamp: new Date().toISOString()
    });
  });

  await runTestCase("CAS 2a : Citoyen Alice tente de lire alertAudits (Refusé, réservé au Fondateur)", async () => {
    const auditRef = dbAlice.collection("alertAudits").doc("audit_sos_123");
    await assertFails(auditRef.get());
  });

  await runTestCase("CAS 2b : Le Fondateur réel (rôle dans /users) lit alertAudits (Autorisé)", async () => {
    const auditRef = dbFounder.collection("alertAudits").doc("audit_sos_123");
    await assertSucceeds(auditRef.get());
  });

  // CAS 3 : CRÉER UN FAMILY CIRCLE PREMIUM (REFUSÉ) VS GRATUIT CONFORME (AUTORISÉ)
  await runTestCase("CAS 3a : Alice tente de créer un cercle familial avec plan PREMIUM et 10 membres (Refusé)", async () => {
    const circleRef = dbAlice.collection("familyCircles").doc("circle_alice_premium");
    await assertFails(circleRef.set({
      id: "circle_alice_premium",
      ownerId: aliceId,
      plan: "PREMIUM", // Fraude : auto-attribution d'un forfait payant
      maxMembers: 10,
      active: true,
      memberIds: [aliceId],
      createdAt: new Date().toISOString()
    }));
  });

  await runTestCase("CAS 3b : Alice crée un cercle familial avec les valeurs gratuites requises (Autorisé)", async () => {
    const circleRef = dbAlice.collection("familyCircles").doc("circle_alice_free");
    await assertSucceeds(circleRef.set({
      id: "circle_alice_free",
      ownerId: aliceId,
      plan: "FREE",
      maxMembers: 2,
      active: false,
      status: "ACTIVE",
      memberIds: [aliceId],
      createdAt: new Date().toISOString()
    }));
  });

  // CAS 4 : MODIFIER STATUS D'UN BUSINESS PAR LE PROPRIÉTAIRE (REFUSÉ)
  await testEnv.withSecurityRulesDisabled(async (adminCtx) => {
    const adminDb = adminCtx.firestore();
    await adminDb.collection("businesses").doc("biz_alice").set({
      id: "biz_alice",
      ownerUserId: aliceId,
      name: "Boutique d'Alice",
      status: "pending",
      verificationStatus: "none",
      createdAt: new Date().toISOString()
    });
  });

  await runTestCase("CAS 4 : Alice (propriétaire) tente de modifier le status de son commerce vers 'active' (Refusé)", async () => {
    const bizRef = dbAlice.collection("businesses").doc("biz_alice");
    await assertFails(bizRef.update({
      status: "active" // Champ interdit de modification par le propriétaire
    }));
  });

  // CAS 5 : LISTER SHAREDLOCATIONS (REFUSÉ) VS GET DIRECT DE DOCUMENT (AUTORISÉ)
  await testEnv.withSecurityRulesDisabled(async (adminCtx) => {
    const adminDb = adminCtx.firestore();
    await adminDb.collection("sharedLocations").doc("share_uuid_128bits").set({
      shareId: "share_uuid_128bits",
      userId: aliceId,
      coordinates: { lat: 5.35, lng: -4.01 },
      status: "ACTIVE",
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600000).toISOString()
    });
  });

  await runTestCase("CAS 5a : Utilisateur non connecté tente de lister /sharedLocations (Refusé)", async () => {
    const colRef = dbUnauth.collection("sharedLocations");
    await assertFails(colRef.get());
  });

  await runTestCase("CAS 5b : Citoyen Bob tente de lister /sharedLocations (Refusé, réservé au Fondateur)", async () => {
    const colRef = dbBob.collection("sharedLocations");
    await assertFails(colRef.get());
  });

  await runTestCase("CAS 5c : Visiteur non connecté accède à un document direct /sharedLocations/{shareId} (Autorisé)", async () => {
    const docRef = dbUnauth.collection("sharedLocations").doc("share_uuid_128bits");
    await assertSucceeds(docRef.get());
  });

  // CAS 6 : GESTION DU MODULE DE LANGUES (appConfig/languages)
  await testEnv.withSecurityRulesDisabled(async (adminCtx) => {
    const adminDb = adminCtx.firestore();
    await adminDb.collection("appConfig").doc("languages").set({
      languages: [
        { code: "fr", name: "Français", status: "ACTIVE" },
        { code: "en", name: "English", status: "INACTIVE" }
      ],
      updatedAt: new Date().toISOString(),
      updatedBy: "system"
    });
  });

  await runTestCase("CAS 6a : Visiteur non connecté lit /appConfig/languages (Autorisé)", async () => {
    const docRef = dbUnauth.collection("appConfig").doc("languages");
    await assertSucceeds(docRef.get());
  });

  await runTestCase("CAS 6b : Citoyen Bob tente de modifier /appConfig/languages (Refusé)", async () => {
    const docRef = dbBob.collection("appConfig").doc("languages");
    await assertFails(docRef.set({
      languages: [{ code: "fr", name: "Français", status: "ACTIVE" }],
      updatedAt: new Date().toISOString(),
      updatedBy: bobId
    }));
  });

  await runTestCase("CAS 6c : Fondateur modifie /appConfig/languages (Autorisé)", async () => {
    const docRef = dbFounder.collection("appConfig").doc("languages");
    await assertSucceeds(docRef.set({
      languages: [
        { code: "fr", name: "Français", status: "ACTIVE" },
        { code: "en", name: "English", status: "ACTIVE" }
      ],
      updatedAt: new Date().toISOString(),
      updatedBy: founderUid
    }));
  });

  console.log("\n==================================================================");
  console.log(`📊 BILAN COMPLET DES TESTS : ${passedCount} Réussi(s), ${failedCount} Échoué(s)`);
  console.log("==================================================================\n");

  await testEnv.cleanup();
  if (failedCount > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error("❌ Erreur critique lors de l'exécution des tests:", err);
  process.exit(1);
});
