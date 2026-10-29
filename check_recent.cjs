const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

async function checkRecentDocs() {
  const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  if (getApps().length === 0) {
    initializeApp({ credential: cert(sa), projectId: sa.project_id });
  }
  const db = getFirestore();

  console.log("=== CHECKING ALL RECENT DOCUMENTS CREATED IN PAST 48 HOURS ACROSS ALL COLLECTIONS ===");
  const collections = await db.listCollections();

  for (const col of collections) {
    try {
      const snap = await col.get();
      snap.forEach(d => {
        const data = d.data();
        const dateStr = data.createdAt || data.timestamp || data.updatedAt || data.queuedAt;
        if (dateStr) {
          const t = new Date(dateStr).getTime();
          // If created after Oct 25 2026 00:00:00 GMT
          if (t > new Date("2026-10-25T00:00:00Z").getTime()) {
            console.log(`[RECENT] Col: ${col.id} | ID: ${d.id} | Date: ${dateStr} | Title: "${data.title || data.caption || data.content || ''}" | Author: ${data.authorName || data.authorPseudo || data.authorId || ''}`);
          }
        }
      });
    } catch (e) {}
  }
  process.exit(0);
}

checkRecentDocs();
