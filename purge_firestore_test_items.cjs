const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

async function purgeFirestoreTestItems() {
  const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  if (getApps().length === 0) {
    initializeApp({ credential: cert(sa), projectId: sa.project_id });
  }
  const db = getFirestore();

  console.log("=== CHECKING & PURGING ANY FIRESTORE TEST ITEMS ===");
  const collectionsToCheck = [
    "publications",
    "incidents",
    "comments",
    "alerts",
    "sosAlerts",
    "sharedLocations",
    "notifications",
    "founder_notifications",
    "situations"
  ];

  let deletedCount = 0;

  for (const colName of collectionsToCheck) {
    const snap = await db.collection(colName).get();
    for (const docSnap of snap.docs) {
      const data = docSnap.data();
      const id = docSnap.id;
      const text = JSON.stringify(data).toLowerCase();
      const idLower = id.toLowerCase();

      const isTestDoc = 
        text.includes("test signalement") ||
        idLower.startsWith("test_") ||
        idLower.startsWith("test-") ||
        text.includes("inondation carrefour palmerale") ||
        text.includes("accident grave riviera 3 avec 3 photos") ||
        text.includes("incendie de marché avec photo");

      if (isTestDoc) {
        console.log(`Found test doc to delete: [${colName}] ID: ${id}`);
        // Delete subcollections first
        try {
          const subCols = await docSnap.ref.listCollections();
          for (const sub of subCols) {
            const subSnap = await sub.get();
            for (const subDoc of subSnap.docs) {
              await subDoc.ref.delete();
            }
          }
        } catch (e) {}

        await docSnap.ref.delete();
        console.log(`  -> DELETED [${colName}] ${id}`);
        deletedCount++;
      }
    }
  }

  console.log(`\nTotal Firestore test documents deleted: ${deletedCount}`);

  // Re-read publications & incidents to confirm current state
  console.log("\n=== CURRENT PUBLICATIONS IN FIRESTORE AFTER PURGE ===");
  const pubSnap = await db.collection("publications").get();
  pubSnap.forEach(d => {
    const data = d.data();
    console.log(`PUB: ${d.id} | Title: "${data.title || data.caption || ''}" | Author: ${data.authorPseudo || data.authorName}`);
  });

  console.log("\n=== CURRENT INCIDENTS IN FIRESTORE AFTER PURGE ===");
  const incSnap = await db.collection("incidents").get();
  incSnap.forEach(d => {
    const data = d.data();
    console.log(`INC: ${d.id} | Title: "${data.title || ''}" | Author: ${data.authorPseudo || data.authorName}`);
  });

  process.exit(0);
}

purgeFirestoreTestItems().catch(console.error);
