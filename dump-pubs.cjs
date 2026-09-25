
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

async function dumpPublications() {
  if (require("firebase-admin/app").getApps().length === 0) {
    initializeApp({
      projectId: process.env.VITE_FIREBASE_PROJECT_ID || "afri-3e790"
    });
  }
  const db = getFirestore();
  const snapshot = await db.collection("publications").orderBy("createdAt", "desc").limit(10).get();
  
  console.log(`Found ${snapshot.size} publications.`);
  snapshot.forEach(doc => {
    const data = doc.data();
    console.log(`--- ID: ${doc.id} ---`);
    console.log(`Author: ${data.authorName}`);
    console.log(`Caption: ${data.caption}`);
    console.log(`MediaType: ${data.mediaType}`);
    console.log(`MediaUrl: ${data.mediaUrl}`);
    console.log(`Status: ${data.status}`);
    console.log(`Created At: ${data.createdAt}`);
  });
}

dumpPublications();
