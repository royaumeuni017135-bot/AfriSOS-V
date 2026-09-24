import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

async function run() {
  const targetProjectId = process.env.VITE_FIREBASE_PROJECT_ID || "afri-3e790";
  if (getApps().length === 0) {
    initializeApp({
      projectId: targetProjectId
    });
  }
  const db = getFirestore();
  console.log("Connected to Firestore Project:", targetProjectId);

  // Get last 5 publications
  const snapshot = await db.collection("publications")
    .orderBy("createdAt", "desc")
    .limit(5)
    .get();

  if (snapshot.empty) {
    console.log("No publications found in Firestore !");
    return;
  }

  console.log(`\n--- LAST 5 PUBLICATIONS ---`);
  snapshot.forEach(doc => {
    const data = doc.data();
    console.log(`\nID: ${doc.id}`);
    console.log(`Author: ${data.authorName} (${data.authorId})`);
    console.log(`Caption: ${data.caption}`);
    console.log(`MediaType: ${data.mediaType}`);
    console.log(`MediaUrl: ${data.mediaUrl}`);
    console.log(`CreatedAt: ${data.createdAt}`);
    console.log(`Status: ${data.status}`);
  });
}

run().catch(console.error);
