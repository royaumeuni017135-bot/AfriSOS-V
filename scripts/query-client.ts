import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs, query, orderBy, limit } from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.VITE_FIREBASE_API_KEY || "AIzaSyDMxtj-gAHaDFd3lqzgrFKEV9q1K0TufA0",
  authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN || "afri-3e790.firebaseapp.com",
  projectId: process.env.VITE_FIREBASE_PROJECT_ID || "afri-3e790",
  storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET || "afri-3e790.firebasestorage.app",
  messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "693925706167",
  appId: process.env.VITE_FIREBASE_APP_ID || "1:693925706167:web:4eef3da8e38e76a6931032"
};

async function run() {
  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);
  console.log("Connected to Firestore via Client SDK. Project ID:", firebaseConfig.projectId);

  const q = query(collection(db, "publications"), orderBy("createdAt", "desc"), limit(5));
  const snapshot = await getDocs(q);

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
