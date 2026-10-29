const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

async function printAll() {
  const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  if (getApps().length === 0) {
    initializeApp({ credential: cert(sa), projectId: sa.project_id });
  }
  const db = getFirestore();

  console.log("=== ALL 10 PUBLICATIONS IN FIRESTORE ===");
  const pubSnap = await db.collection("publications").get();
  pubSnap.forEach(d => {
    const data = d.data();
    console.log(`\nID: ${d.id}`);
    console.log(`  Title: ${data.title}`);
    console.log(`  Caption: ${data.caption}`);
    console.log(`  Author: ${data.authorName} / ${data.authorPseudo} (ID: ${data.authorId})`);
    console.log(`  Created: ${data.createdAt}`);
    console.log(`  Media: ${data.mediaUrl} (${data.mediaType})`);
    console.log(`  Status: ${data.status}`);
  });

  console.log("\n=== ALL 17 INCIDENTS IN FIRESTORE ===");
  const incSnap = await db.collection("incidents").get();
  incSnap.forEach(d => {
    const data = d.data();
    console.log(`\nID: ${d.id}`);
    console.log(`  Title: ${data.title}`);
    console.log(`  Desc: ${data.description}`);
    console.log(`  Author: ${data.authorName} / ${data.authorPseudo} (ID: ${data.authorId})`);
    console.log(`  Created: ${data.createdAt}`);
    console.log(`  Media: ${data.mediaUrl}`);
    console.log(`  Status: ${data.confidenceStatus || data.status}`);
  });

  process.exit(0);
}

printAll();
