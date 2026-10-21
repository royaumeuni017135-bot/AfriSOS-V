import { initializeTestEnvironment, assertSucceeds, assertFails, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import * as fs from 'fs';
import * as path from 'path';

async function testVotes() {
  console.log("=== TEST REPRODUCTION VOTES CITOYENS SUR PUBLICATIONS ===");
  const rules = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8');

  const testEnv = await initializeTestEnvironment({
    projectId: "demo-afrisos-votes",
    firestore: {
      rules,
      host: "127.0.0.1",
      port: 8088
    }
  });

  const aliceId = "citoyen_alice";
  const bobId = "citoyen_bob";
  const founderUid = "fondateur_sylvester_uid";

  const aliceCtx = testEnv.authenticatedContext(aliceId);
  const bobCtx = testEnv.authenticatedContext(bobId);
  const founderCtx = testEnv.authenticatedContext(founderUid);

  const dbAlice = aliceCtx.firestore();
  const dbBob = bobCtx.firestore();
  const dbFounder = founderCtx.firestore();

  await testEnv.clearFirestore();

  // Setup founder user doc
  await testEnv.withSecurityRulesDisabled(async (adminCtx) => {
    const adminDb = adminCtx.firestore();
    await adminDb.collection("users").doc(founderUid).set({
      uid: founderUid,
      email: "founder@afrisos.online",
      role: "FOUNDER"
    });
    await adminDb.collection("users").doc(aliceId).set({
      uid: aliceId,
      email: "alice@test.com",
      role: "USER"
    });
    await adminDb.collection("users").doc(bobId).set({
      uid: bobId,
      email: "bob@test.com",
      role: "USER"
    });

    // Publications feed module active
    await adminDb.collection("systemModules").doc("publications_feed").set({
      id: "publications_feed",
      status: "ACTIVE",
      isCitizenVisible: true
    });

    // Create a publication by Alice
    await adminDb.collection("publications").doc("pub_alice_1").set({
      id: "pub_alice_1",
      authorId: aliceId,
      authorName: "Alice",
      caption: "Bonjour tout le monde",
      mediaType: "TEXT",
      status: "PUBLISHED",
      visibility: "PUBLIC",
      likesCount: 0,
      likedBy: [],
      dislikesCount: 0,
      dislikedBy: [],
      commentsCount: 0,
      createdAt: new Date().toISOString()
    });
  });

  console.log("\n--- TEST 1 : Bob like la publication d'Alice ---");
  const now = new Date().toISOString();
  try {
    await dbBob.collection("publications").doc("pub_alice_1").set({
      likedBy: [bobId],
      likesCount: 1,
      dislikedBy: [],
      dislikesCount: 0,
      updatedAt: now
    }, { merge: true });
    console.log("✅ TEST 1 : Bob like réussi !");
  } catch (err: any) {
    console.log("❌ TEST 1 : Bob like échoué !", err.message);
  }

  console.log("\n--- TEST 2 : Bob retire son like ---");
  try {
    await dbBob.collection("publications").doc("pub_alice_1").set({
      likedBy: [],
      likesCount: 0,
      dislikedBy: [],
      dislikesCount: 0,
      updatedAt: new Date().toISOString()
    }, { merge: true });
    console.log("✅ TEST 2 : Retrait like réussi !");
  } catch (err: any) {
    console.log("❌ TEST 2 : Retrait like échoué !", err.message);
  }

  console.log("\n--- TEST 3 : Bob dislike la publication d'Alice ---");
  try {
    await dbBob.collection("publications").doc("pub_alice_1").set({
      likedBy: [],
      likesCount: 0,
      dislikedBy: [bobId],
      dislikesCount: 1,
      updatedAt: new Date().toISOString()
    }, { merge: true });
    console.log("✅ TEST 3 : Bob dislike réussi !");
  } catch (err: any) {
    console.log("❌ TEST 3 : Bob dislike échoué !", err.message);
  }

  console.log("\n--- TEST 4 : Bob passe de dislike à like ---");
  try {
    await dbBob.collection("publications").doc("pub_alice_1").set({
      likedBy: [bobId],
      likesCount: 1,
      dislikedBy: [],
      dislikesCount: 0,
      updatedAt: new Date().toISOString()
    }, { merge: true });
    console.log("✅ TEST 4 : Passage dislike -> like réussi !");
  } catch (err: any) {
    console.log("❌ TEST 4 : Passage dislike -> like échoué !", err.message);
  }

  console.log("\n--- TEST 5 : Que se passe-t-il si la publication N'A PAS likedBy initialement (ancienne publication) ? ---");
  await testEnv.withSecurityRulesDisabled(async (adminCtx) => {
    const adminDb = adminCtx.firestore();
    await adminDb.collection("publications").doc("pub_old_without_arrays").set({
      id: "pub_old_without_arrays",
      authorId: aliceId,
      caption: "Ancienne publication",
      mediaType: "TEXT",
      status: "PUBLISHED",
      createdAt: new Date().toISOString()
      // PAS de likedBy, dislikedBy, likesCount, dislikesCount
    });
  });

  try {
    await dbBob.collection("publications").doc("pub_old_without_arrays").set({
      likedBy: [bobId],
      likesCount: 1,
      dislikedBy: [],
      dislikesCount: 0,
      updatedAt: new Date().toISOString()
    }, { merge: true });
    console.log("✅ TEST 5 : Vote sur ancienne publication sans tableau réussi !");
  } catch (err: any) {
    console.log("❌ TEST 5 : Vote sur ancienne publication sans tableau échoué !", err.message);
  }

  console.log("\n--- TEST 6 : Que se passe-t-il avec update() au lieu de set(..., {merge: true}) ? ---");
  try {
    await dbBob.collection("publications").doc("pub_alice_1").update({
      likedBy: [],
      likesCount: 0,
      dislikedBy: [],
      dislikesCount: 0,
      updatedAt: new Date().toISOString()
    });
    console.log("✅ TEST 6 : update() réussi !");
  } catch (err: any) {
    console.log("❌ TEST 6 : update() échoué !", err.message);
  }

  console.log("\n--- TEST 7 : Fraude - Bob essaie de liker avec l'ID d'Alice ---");
  try {
    await dbBob.collection("publications").doc("pub_alice_1").set({
      likedBy: [aliceId],
      likesCount: 1,
      dislikedBy: [],
      dislikesCount: 0,
      updatedAt: new Date().toISOString()
    }, { merge: true });
    console.log("❌ TEST 7 : Fraude acceptée (ANORMAL) !");
  } catch (err: any) {
    console.log("✅ TEST 7 : Fraude correctement bloquée par la règle !", err.message);
  }

  console.log("\n--- TEST 8 : Fraude - Bob essaie d'augmenter likesCount à 10 sans ajouter 10 personnes ---");
  try {
    await dbBob.collection("publications").doc("pub_alice_1").set({
      likedBy: [bobId],
      likesCount: 10,
      dislikedBy: [],
      dislikesCount: 0,
      updatedAt: new Date().toISOString()
    }, { merge: true });
    console.log("❌ TEST 8 : Compteur falsifié accepté (ANORMAL) !");
  } catch (err: any) {
    console.log("✅ TEST 8 : Compteur falsifié correctement bloqué !", err.message);
  }

  await testEnv.cleanup();
}

testVotes().catch(console.error);
