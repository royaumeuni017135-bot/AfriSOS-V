const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

async function checkMoreCollections() {
  const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  if (getApps().length === 0) {
    initializeApp({ credential: cert(sa), projectId: sa.project_id });
  }
  const db = getFirestore();

  const cols = ["alerts", "founderAnnouncements", "situations", "scamReports", "outageReports", "serviceRequests"];
  for (const c of cols) {
    const snap = await db.collection(c).get();
    console.log(`\n=== Collection [${c}]: ${snap.size} docs ===`);
    snap.forEach(d => {
      const data = d.data();
      const txt = JSON.stringify(data).toLowerCase();
      if (txt.includes("test") || txt.includes("palmer") || txt.includes("riviera") || txt.includes("marché")) {
        console.log(`  MATCH ${d.id}: Title="${data.title}" Caption="${data.caption}" Desc="${data.description}" Author="${data.authorName || data.createdBy}"`);
      }
    });
  }
  process.exit(0);
}

checkMoreCollections();
