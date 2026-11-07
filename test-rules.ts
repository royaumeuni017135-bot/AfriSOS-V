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
    const expiresAtMsValid = Date.now() + 3600000;
    await adminDb.collection("sharedLocations").doc("share_uuid_128bits").set({
      shareId: "share_uuid_128bits",
      userId: aliceId,
      coordinates: { lat: 5.35, lng: -4.01 },
      status: "ACTIVE",
      createdAt: new Date().toISOString(),
      expiresAt: new Date(expiresAtMsValid).toISOString(),
      expiresAtMs: expiresAtMsValid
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

  // CAS 7 : VOTES SUR PUBLICATIONS & INTERRUPTEURS ALLOWLIKES / ALLOWCOMMENTS
  await testEnv.withSecurityRulesDisabled(async (adminCtx) => {
    const adminDb = adminCtx.firestore();
    // Module publications_comments actif
    await adminDb.collection("systemModules").doc("publications_comments").set({
      id: "publications_comments",
      status: "ACTIVE",
      isCitizenVisible: true
    });

    // Publication 1 par Alice (normal, allowLikes=true, allowComments=true)
    await adminDb.collection("publications").doc("pub_test_normal").set({
      id: "pub_test_normal",
      authorId: aliceId,
      caption: "Publication de test Alice",
      mediaType: "TEXT",
      status: "PUBLISHED",
      likesCount: 0,
      likedBy: [],
      dislikesCount: 0,
      dislikedBy: [],
      commentsCount: 0,
      createdAt: new Date().toISOString()
    });

    // Publication 2 par Alice (allowLikes=false)
    await adminDb.collection("publications").doc("pub_no_likes").set({
      id: "pub_no_likes",
      authorId: aliceId,
      caption: "Publication sans likes",
      mediaType: "TEXT",
      status: "PUBLISHED",
      allowLikes: false,
      allowComments: true,
      likesCount: 0,
      likedBy: [],
      dislikesCount: 0,
      dislikedBy: [],
      createdAt: new Date().toISOString()
    });

    // Publication 3 par Alice (allowComments=false)
    await adminDb.collection("publications").doc("pub_no_comments").set({
      id: "pub_no_comments",
      authorId: aliceId,
      caption: "Publication sans commentaires",
      mediaType: "TEXT",
      status: "PUBLISHED",
      allowLikes: true,
      allowComments: false,
      likesCount: 0,
      likedBy: [],
      commentsCount: 0,
      createdAt: new Date().toISOString()
    });

    // Publication 4 ancienne (sans champs allowLikes / allowComments)
    await adminDb.collection("publications").doc("pub_old_legacy").set({
      id: "pub_old_legacy",
      authorId: aliceId,
      caption: "Ancienne publication legacy",
      mediaType: "TEXT",
      status: "PUBLISHED",
      createdAt: new Date().toISOString()
    });
  });

  await runTestCase("CAS 7a : Citoyen Bob vote sur la publication d'Alice (Autorisé)", async () => {
    const pubRef = dbBob.collection("publications").doc("pub_test_normal");
    await assertSucceeds(pubRef.set({
      likedBy: [bobId],
      likesCount: 1,
      dislikedBy: [],
      dislikesCount: 0,
      updatedAt: new Date().toISOString()
    }, { merge: true }));
  });

  await runTestCase("CAS 7b : Citoyen Bob vote avec l'UID d'un tiers (Refusé)", async () => {
    const pubRef = dbBob.collection("publications").doc("pub_test_normal");
    await assertFails(pubRef.set({
      likedBy: ["autre_uid"],
      likesCount: 1,
      dislikedBy: [],
      dislikesCount: 0,
      updatedAt: new Date().toISOString()
    }, { merge: true }));
  });

  await runTestCase("CAS 7c : Citoyen Bob modifie le compteur de +5 au lieu de +1 (Refusé)", async () => {
    const pubRef = dbBob.collection("publications").doc("pub_test_normal");
    await assertFails(pubRef.set({
      likedBy: [bobId],
      likesCount: 5, // Falsification : 5 likes au lieu de 1
      dislikedBy: [],
      dislikesCount: 0,
      updatedAt: new Date().toISOString()
    }, { merge: true }));
  });

  await runTestCase("CAS 7d : Citoyen Bob vote sur une publication avec allowLikes=false (Refusé)", async () => {
    const pubRef = dbBob.collection("publications").doc("pub_no_likes");
    await assertFails(pubRef.set({
      likedBy: [bobId],
      likesCount: 1,
      dislikedBy: [],
      dislikesCount: 0,
      updatedAt: new Date().toISOString()
    }, { merge: true }));
  });

  await runTestCase("CAS 7e : Citoyen Bob commente une publication avec allowComments=false (Refusé)", async () => {
    const commentRef = dbBob.collection("publications").doc("pub_no_comments").collection("comments").doc("comm_bob_1");
    await assertFails(commentRef.set({
      id: "comm_bob_1",
      authorId: bobId,
      text: "Tentative de commentaire interdit",
      createdAt: new Date().toISOString()
    }));
  });

  await runTestCase("CAS 7f : Citoyen Bob vote sur une ancienne publication sans ces champs (Autorisé)", async () => {
    const pubRef = dbBob.collection("publications").doc("pub_old_legacy");
    await assertSucceeds(pubRef.set({
      likedBy: [bobId],
      likesCount: 1,
      dislikedBy: [],
      dislikesCount: 0,
      updatedAt: new Date().toISOString()
    }, { merge: true }));
  });

  await runTestCase("CAS 7g : L'auteur Alice modifie allowLikes sur sa publication (Autorisé)", async () => {
    const pubRef = dbAlice.collection("publications").doc("pub_test_normal");
    await assertSucceeds(pubRef.update({
      allowLikes: false,
      updatedAt: new Date().toISOString()
    }));
  });

  await runTestCase("CAS 7h : Citoyen Bob (non-auteur) tente de modifier allowLikes sur la publication d'Alice (Refusé)", async () => {
    const pubRef = dbBob.collection("publications").doc("pub_test_normal");
    await assertFails(pubRef.update({
      allowLikes: true,
      updatedAt: new Date().toISOString()
    }));
  });

  // CAS 8 : SERVICE REQUESTS (CRÉATION CITOYEN REFUSÉE, FONDATEUR ACCEPTÉE, ANNULATION PROPRIÉTAIRE ACCEPTÉE)
  await runTestCase("CAS 8a : Création serviceRequests par un citoyen (Refusée)", async () => {
    const reqRef = dbAlice.collection("serviceRequests").doc("req_citizen_1");
    await assertFails(reqRef.set({
      requestId: "req_citizen_1",
      userId: aliceId,
      serviceId: "srv_depannage_auto",
      status: "SEARCHING",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }));
  });

  await runTestCase("CAS 8b : Création serviceRequests par le Fondateur (Acceptée)", async () => {
    const reqRef = dbFounder.collection("serviceRequests").doc("req_founder_1");
    await assertSucceeds(reqRef.set({
      requestId: "req_founder_1",
      userId: aliceId,
      serviceId: "srv_depannage_auto",
      status: "SEARCHING",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }));
  });

  await runTestCase("CAS 8c : Annulation de sa propre demande serviceRequests par le propriétaire (Acceptée)", async () => {
    const reqRef = dbAlice.collection("serviceRequests").doc("req_founder_1");
    await assertSucceeds(reqRef.update({
      status: "CANCELLED",
      updatedAt: new Date().toISOString()
    }));
  });

  // CAS 9 : AFRISOS_FEEDBACKS (FEEDBACK VALIDE ACCEPTÉ, STATUT 'TRAITE' OU DESCRIPTION 6000 CARACTÈRES REFUSÉ)
  await runTestCase("CAS 9a : Feedback valide par un citoyen (BUG NOUVEAU et SUGGESTION NOUVELLE) (Accepté)", async () => {
    const bugRef = dbAlice.collection("afrisos_feedbacks").doc("bug_valid_1");
    await assertSucceeds(bugRef.set({
      id: "bug_valid_1",
      userId: aliceId,
      type: "BUG",
      status: "NOUVEAU",
      category: "Général",
      description: "L'écran clignote sur la carte.",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }));

    const sugRef = dbAlice.collection("afrisos_feedbacks").doc("sug_valid_1");
    await assertSucceeds(sugRef.set({
      id: "sug_valid_1",
      userId: aliceId,
      type: "SUGGESTION",
      status: "NOUVELLE",
      category: "Général",
      description: "Ajouter un filtre par commune.",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }));
  });

  await runTestCase("CAS 9b : Feedback avec statut 'TRAITE' par un citoyen (Refusé)", async () => {
    const badStatusRef = dbAlice.collection("afrisos_feedbacks").doc("bug_bad_status");
    await assertFails(badStatusRef.set({
      id: "bug_bad_status",
      userId: aliceId,
      type: "BUG",
      status: "TRAITE",
      category: "Général",
      description: "Tentative de forcer un statut traité.",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }));
  });

  await runTestCase("CAS 9c : Feedback avec description de 6000 caractères par un citoyen (Refusé)", async () => {
    const longDescRef = dbAlice.collection("afrisos_feedbacks").doc("bug_long_desc");
    await assertFails(longDescRef.set({
      id: "bug_long_desc",
      userId: aliceId,
      type: "BUG",
      status: "NOUVEAU",
      category: "Général",
      description: "A".repeat(6000),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }));
  });

  await runTestCase("CAS 9d : Feedback incluant notifiedFounderAt par un citoyen (Refusé)", async () => {
    const notifiedRef = dbAlice.collection("afrisos_feedbacks").doc("bug_notified");
    await assertFails(notifiedRef.set({
      id: "bug_notified",
      userId: aliceId,
      type: "BUG",
      status: "NOUVEAU",
      category: "Général",
      description: "Bug légitime mais avec champ réservé serveur",
      notifiedFounderAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }));
  });

  // CAS 10 : SHAREDLOCATIONS VIE PRIVÉE (EXPIRESATMS SUR GET, CREATE, UPDATE)
  await testEnv.withSecurityRulesDisabled(async (adminCtx) => {
    const adminDb = adminCtx.firestore();
    const expiredMs = Date.now() - 60000;
    await adminDb.collection("sharedLocations").doc("share_expired_1").set({
      shareId: "share_expired_1",
      userId: aliceId,
      coordinates: { lat: 5.35, lng: -4.01 },
      status: "ACTIVE",
      createdAt: new Date(expiredMs - 900000).toISOString(),
      expiresAt: new Date(expiredMs).toISOString(),
      expiresAtMs: expiredMs
    });

    await adminDb.collection("sharedLocations").doc("share_legacy_no_ms").set({
      shareId: "share_legacy_no_ms",
      userId: aliceId,
      coordinates: { lat: 5.35, lng: -4.01 },
      status: "ACTIVE",
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600000).toISOString()
    });
  });

  await runTestCase("CAS 10a : get d'un partage actif non expiré (Accepté)", async () => {
    const docRef = dbUnauth.collection("sharedLocations").doc("share_uuid_128bits");
    await assertSucceeds(docRef.get());
  });

  await runTestCase("CAS 10b : get d'un partage expiré (expiresAtMs <= request.time) (Refusé)", async () => {
    const docRef = dbUnauth.collection("sharedLocations").doc("share_expired_1");
    await assertFails(docRef.get());
  });

  await runTestCase("CAS 10c : get d'un ancien document sans expiresAtMs (Refusé)", async () => {
    const docRef = dbUnauth.collection("sharedLocations").doc("share_legacy_no_ms");
    await assertFails(docRef.get());
  });

  await runTestCase("CAS 10d : create avec expiration à +2 jours (Refusé)", async () => {
    const twoDaysMs = Date.now() + 2 * 24 * 3600 * 1000;
    const docRef = dbAlice.collection("sharedLocations").doc("share_too_long");
    await assertFails(docRef.set({
      shareId: "share_too_long",
      userId: aliceId,
      coordinates: { lat: 5.35, lng: -4.01, accuracy: 10 },
      status: "ACTIVE",
      createdAt: new Date().toISOString(),
      expiresAt: new Date(twoDaysMs).toISOString(),
      expiresAtMs: twoDaysMs
    }));
  });

  await runTestCase("CAS 10e : create valide à +15 min (Accepté)", async () => {
    const fifteenMinMs = Date.now() + 15 * 60 * 1000;
    const docRef = dbAlice.collection("sharedLocations").doc("share_valid_15m");
    await assertSucceeds(docRef.set({
      shareId: "share_valid_15m",
      userId: aliceId,
      coordinates: { lat: 5.35, lng: -4.01, accuracy: 10 },
      status: "ACTIVE",
      createdAt: new Date().toISOString(),
      expiresAt: new Date(fifteenMinMs).toISOString(),
      expiresAtMs: fifteenMinMs
    }));
  });

  await runTestCase("CAS 10f : modification de expiresAtMs par le propriétaire (Refusée)", async () => {
    const docRef = dbAlice.collection("sharedLocations").doc("share_valid_15m");
    await assertFails(docRef.update({
      expiresAtMs: Date.now() + 60 * 60 * 1000,
      updatedAt: new Date().toISOString()
    }));
  });

  // CAS 11 : PROTECTION DES CHAMPS TÉLÉPHONE VÉRIFIÉS SUR /USERS/{UID}
  await runTestCase("CAS 11a : création de profil citoyen légitime sans champs téléphone réservés (Autorisée)", async () => {
    const userRef = dbAlice.collection("users").doc(aliceId);
    await assertSucceeds(userRef.set({
      displayName: "Alice Citoyenne",
      email: "alice@afrisos.online",
      city: "Abidjan",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }));
  });

  for (const forbiddenField of ["phoneHash", "phoneVerified", "isPhoneVerified", "linkedUserId"] as const) {
    await runTestCase(`CAS 11b : création de /users/{uid} avec ${forbiddenField} par le client (Refusée)`, async () => {
      const bobUserRef = dbBob.collection("users").doc(bobId);
      await assertFails(bobUserRef.set({
        displayName: "Bob",
        [forbiddenField]: forbiddenField.includes("Verified") ? true : "forged_value"
      }));
    });

    await runTestCase(`CAS 11c : mise à jour de /users/{uid} avec ${forbiddenField} par le client (Refusée)`, async () => {
      const userRef = dbAlice.collection("users").doc(aliceId);
      await assertFails(userRef.update({
        [forbiddenField]: forbiddenField.includes("Verified") ? true : "forged_value",
        updatedAt: new Date().toISOString()
      }));
    });
  }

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
