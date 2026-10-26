const { initializeApp, getApps } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const fs = require("fs");
const path = require("path");

async function scan() {
  if (getApps().length === 0) {
    initializeApp({
      projectId: process.env.VITE_FIREBASE_PROJECT_ID || "afri-3e790"
    });
  }
  const db = getFirestore();

  const collections = [
    "incidents",
    "publications",
    "comments",
    "sosAlerts",
    "sharedLocations",
    "notifications",
    "founder_notifications",
    "alerts"
  ];

  console.log("=== SCANNING FIRESTORE COLLECTIONS ===");
  const matchedDocs = [];
  const testAuthorIds = new Set();

  // First pass: look for "Test Signalement" or "test signalement" in text fields
  for (const col of collections) {
    try {
      const snap = await db.collection(col).get();
      console.log(`Collection ${col}: ${snap.size} documents.`);
      snap.forEach(docSnap => {
        const data = docSnap.data();
        const id = docSnap.id;
        const textToSearch = [
          id,
          data.title || "",
          data.description || "",
          data.caption || "",
          data.text || "",
          data.content || "",
          data.authorName || "",
          data.authorPseudo || ""
        ].join(" ").toLowerCase();

        if (textToSearch.includes("test signalement") || textToSearch.includes("test-signalement")) {
          matchedDocs.push({
            collection: col,
            id: id,
            data: data
          });
          if (data.authorId) {
            testAuthorIds.add(data.authorId);
          }
        }
      });
    } catch (err) {
      console.error(`Error scanning ${col}:`, err.message);
    }
  }

  console.log(`Found ${matchedDocs.length} initial matching documents.`);
  console.log(`Identified test author IDs:`, Array.from(testAuthorIds));

  // Also check subcollections of publications (like comments subcollection if any)
  try {
    const pubSnap = await db.collection("publications").get();
    for (const pubDoc of pubSnap.docs) {
      const commentsSub = await db.collection("publications").doc(pubDoc.id).collection("comments").get();
      if (commentsSub.size > 0) {
        commentsSub.forEach(cDoc => {
          const cData = cDoc.data();
          const text = [cDoc.id, cData.content || "", cData.authorName || ""].join(" ").toLowerCase();
          if (text.includes("test signalement") || (cData.authorId && testAuthorIds.has(cData.authorId))) {
            matchedDocs.push({
              collection: `publications/${pubDoc.id}/comments`,
              id: cDoc.id,
              data: cData
            });
          }
        });
      }
    }
  } catch (err) {
    console.error("Error scanning subcollections:", err.message);
  }

  // Second pass: if we have testAuthorIds, also find any other documents created by those authorIds
  if (testAuthorIds.size > 0) {
    for (const col of collections) {
      try {
        const snap = await db.collection(col).get();
        snap.forEach(docSnap => {
          const data = docSnap.data();
          const id = docSnap.id;
          if (data.authorId && testAuthorIds.has(data.authorId)) {
            // Check if not already added
            if (!matchedDocs.some(m => m.collection === col && m.id === id)) {
              matchedDocs.push({
                collection: col,
                id: id,
                data: data,
                matchedBy: "authorId"
              });
            }
          }
        });
      } catch (err) {
        console.error(`Error scanning by authorId on ${col}:`, err.message);
      }
    }
  }

  // Check users collection for the test author
  for (const authorId of testAuthorIds) {
    try {
      const uDoc = await db.collection("users").doc(authorId).get();
      if (uDoc.exists) {
        matchedDocs.push({
          collection: "users",
          id: authorId,
          data: uDoc.data(),
          isUserDoc: true
        });
      }
    } catch (e) {
      console.warn("Could not fetch user doc:", e.message);
    }
  }

  // Save JSON backup
  const backupPath = path.join(__dirname, "test_signalements_backup.json");
  fs.writeFileSync(backupPath, JSON.stringify(matchedDocs, null, 2), "utf8");
  console.log(`Backup saved to ${backupPath} (${matchedDocs.length} items).`);

  // Detailed report
  console.log("\n=== DETAILED LIST OF MATCHING DOCUMENTS ===");
  matchedDocs.forEach((item, idx) => {
    const d = item.data;
    const title = d.title || d.caption || d.content || d.description || "(sans titre)";
    const author = d.authorPseudo || d.authorName || d.authorId || "(inconnu)";
    const date = d.createdAt || d.timestamp || d.updatedAt || "(sans date)";
    const media = d.mediaUrl ? `Media: ${d.mediaUrl} (${d.mediaType || "N/A"})` : "Aucun média direct";
    const mediaCount = Array.isArray(d.mediaUrls) ? d.mediaUrls.length : (d.mediaUrl ? 1 : 0);
    const comments = d.commentsCount || (Array.isArray(d.comments) ? d.comments.length : 0);
    const likes = d.likesCount || (Array.isArray(d.likedBy) ? d.likedBy.length : 0);
    const dislikes = d.dislikesCount || (Array.isArray(d.dislikedBy) ? d.dislikedBy.length : 0);
    console.log(`[${idx + 1}] Collection: ${item.collection} | ID: ${item.id}`);
    console.log(`    Titre/Texte: "${title.slice(0, 80)}"`);
    console.log(`    Auteur: ${author} (ID: ${d.authorId || item.id})`);
    console.log(`    Date: ${date}`);
    console.log(`    Médias: ${mediaCount} | Commentaires: ${comments} | Votes: ${likes} likes, ${dislikes} dislikes`);
    if (d.mediaUrl) console.log(`    URL: ${d.mediaUrl}`);
    if (Array.isArray(d.mediaUrls)) console.log(`    URLs multiples:`, d.mediaUrls);
  });
}

scan().catch(console.error);
