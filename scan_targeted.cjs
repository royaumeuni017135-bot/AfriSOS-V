const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const fs = require("fs");
const path = require("path");

async function scanTargeted() {
  const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  if (getApps().length === 0) {
    initializeApp({
      credential: cert(sa),
      projectId: sa.project_id
    });
  }
  const db = getFirestore();

  console.log("=== TARGETED SCAN OF REQUESTED COLLECTIONS ===");
  const targetCollections = [
    "incidents",
    "publications",
    "sosAlerts",
    "sharedLocations",
    "notifications",
    "founder_notifications",
    "users"
  ];

  const matchedDocs = [];
  const testAuthorIds = new Set();

  for (const colName of targetCollections) {
    console.log(`\nScanning collection [${colName}]...`);
    const snap = await db.collection(colName).get();
    console.log(`Retrieved ${snap.size} documents from ${colName}.`);

    for (const docSnap of snap.docs) {
      const data = docSnap.data();
      const id = docSnap.id;
      const str = JSON.stringify(data).toLowerCase();
      const idLower = id.toLowerCase();

      // Check if title, description, caption or content contains "test signalement" or "test"
      const isTestSignalement = 
        str.includes("test signalement") || 
        str.includes("test-signalement") ||
        idLower.includes("test-signalement") ||
        idLower.includes("test_signalement") ||
        str.includes("inondation carrefour") ||
        str.includes("accident grave riviera") ||
        str.includes("incendie de march");

      if (isTestSignalement) {
        console.log(`  >>> MATCH in [${colName}] ID: ${id}`);
        matchedDocs.push({
          collection: colName,
          id: id,
          data: data,
          reason: "text_match"
        });
        if (data.authorId) testAuthorIds.add(data.authorId);
        if (data.userId) testAuthorIds.add(data.userId);
      }

      // If it's a publication, check its comments subcollection
      if (colName === "publications") {
        const commentsSnap = await docSnap.ref.collection("comments").get();
        if (commentsSnap.size > 0) {
          for (const cDoc of commentsSnap.docs) {
            const cData = cDoc.data();
            const cStr = JSON.stringify(cData).toLowerCase();
            if (cStr.includes("test signalement") || cDoc.id.toLowerCase().includes("test")) {
              console.log(`  >>> MATCH in comments subcollection: publications/${id}/comments/${cDoc.id}`);
              matchedDocs.push({
                collection: `publications/${id}/comments`,
                id: cDoc.id,
                data: cData,
                reason: "comment_match"
              });
              if (cData.authorId) testAuthorIds.add(cData.authorId);
            }
          }
        }
      }
    }
  }

  // Also check top-level comments collection if it exists
  try {
    const commentsCol = await db.collection("comments").get();
    console.log(`Retrieved ${commentsCol.size} documents from top-level comments.`);
    for (const docSnap of commentsCol.docs) {
      const data = docSnap.data();
      const str = JSON.stringify(data).toLowerCase();
      if (str.includes("test signalement") || docSnap.id.toLowerCase().includes("test")) {
        console.log(`  >>> MATCH in top-level comments: ${docSnap.id}`);
        matchedDocs.push({
          collection: "comments",
          id: docSnap.id,
          data: data,
          reason: "top_level_comment"
        });
        if (data.authorId) testAuthorIds.add(data.authorId);
      }
    }
  } catch (e) {
    console.log("No top-level comments collection or error:", e.message);
  }

  console.log(`\nIdentified testAuthorIds:`, Array.from(testAuthorIds));

  // If testAuthorIds found, search for any other doc by them
  for (const authorId of testAuthorIds) {
    console.log(`Checking remaining docs created by test author: ${authorId}`);
    for (const colName of targetCollections) {
      if (colName === "users") continue;
      const snap = await db.collection(colName).where("authorId", "==", authorId).get();
      for (const d of snap.docs) {
        if (!matchedDocs.some(m => m.collection === colName && m.id === d.id)) {
          console.log(`  >>> ALSO MATCHED by authorId in [${colName}] ID: ${d.id}`);
          matchedDocs.push({
            collection: colName,
            id: d.id,
            data: d.data(),
            reason: `authorId_${authorId}`
          });
        }
      }
    }
  }

  // Also find the user profile doc if present
  for (const authorId of testAuthorIds) {
    const uDoc = await db.collection("users").doc(authorId).get();
    if (uDoc.exists) {
      console.log(`User profile for ${authorId}: pseudo="${uDoc.data().publicPseudo || uDoc.data().pseudo}" role="${uDoc.data().role}"`);
    }
  }

  // Save JSON backup
  const backupPath = path.resolve(process.cwd(), "test_signalements_backup.json");
  fs.writeFileSync(backupPath, JSON.stringify(matchedDocs, null, 2), "utf8");
  console.log(`\nLocal JSON backup saved: ${backupPath} (${matchedDocs.length} items total)`);

  // Report
  console.log("\n=== SUMMARY TABLE OF MATCHED DOCUMENTS ===");
  matchedDocs.forEach((item, idx) => {
    const d = item.data;
    const title = d.title || d.caption || d.description || d.content || "(sans titre)";
    const author = d.authorPseudo || d.authorName || d.authorId || "(inconnu)";
    const date = d.createdAt || d.timestamp || d.updatedAt || "(sans date)";
    const mediaCount = Array.isArray(d.mediaUrls) ? d.mediaUrls.length : (d.mediaUrl ? 1 : 0);
    const commentsCount = d.commentsCount || (Array.isArray(d.comments) ? d.comments.length : 0);
    const likesCount = d.likesCount || (Array.isArray(d.likedBy) ? d.likedBy.length : 0);
    const dislikesCount = d.dislikesCount || (Array.isArray(d.dislikedBy) ? d.dislikedBy.length : 0);

    console.log(`\n[${idx + 1}] Collection: ${item.collection} | ID: ${item.id}`);
    console.log(`    Titre coupé: "${title.slice(0, 60)}"`);
    console.log(`    Auteur: ${author} (ID: ${d.authorId || d.userId || 'N/A'})`);
    console.log(`    Date: ${date}`);
    console.log(`    Médias (${mediaCount}): ${d.mediaUrl || (d.mediaUrls ? d.mediaUrls.join(', ') : 'aucun')}`);
    console.log(`    Votes: ${likesCount} likes / ${dislikesCount} dislikes`);
    console.log(`    Commentaires: ${commentsCount}`);
  });

  process.exit(0);
}

scanTargeted().catch(e => {
  console.error("FATAL:", e);
  process.exit(1);
});
