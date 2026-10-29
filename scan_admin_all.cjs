const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const fs = require("fs");
const path = require("path");

async function scan() {
  const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  if (getApps().length === 0) {
    initializeApp({
      credential: cert(sa),
      projectId: sa.project_id
    });
  }
  const db = getFirestore();

  console.log("=== SCANNING FIRESTORE WITH ADMIN PRIVILEGES ===");
  // List all root collections
  const collections = await db.listCollections();
  console.log(`Found ${collections.length} root collections:`, collections.map(c => c.id));

  const matchedDocs = [];
  const testAuthorIds = new Set();
  const searchTerms = [
    "test signalement",
    "palmerale",
    "palmeraie",
    "riviera 3",
    "incendie de marché",
    "1 photo",
    "3 photos",
    "photo + vidéo"
  ];

  for (const colRef of collections) {
    const colName = colRef.id;
    try {
      const snap = await colRef.get();
      console.log(`Checking [${colName}]: ${snap.size} documents.`);
      for (const docSnap of snap.docs) {
        const data = docSnap.data();
        const id = docSnap.id;

        // Convert data to string for broad search
        const dataStr = JSON.stringify(data).toLowerCase();
        const idLower = id.toLowerCase();

        let matchedTerm = null;
        for (const term of searchTerms) {
          if (dataStr.includes(term) || idLower.includes(term)) {
            matchedTerm = term;
            break;
          }
        }

        if (matchedTerm) {
          console.log(`  -> FOUND in ${colName}/${id} on term "${matchedTerm}"`);
          matchedDocs.push({
            collection: colName,
            id: id,
            matchedTerm: matchedTerm,
            data: data
          });
          if (data.authorId) testAuthorIds.add(data.authorId);
          if (data.userId) testAuthorIds.add(data.userId);
        }

        // Check subcollections
        try {
          const subCols = await docSnap.ref.listCollections();
          for (const subCol of subCols) {
            const subSnap = await subCol.get();
            for (const subDoc of subSnap.docs) {
              const subData = subDoc.data();
              const subDataStr = JSON.stringify(subData).toLowerCase();
              let subMatched = null;
              for (const term of searchTerms) {
                if (subDataStr.includes(term) || subDoc.id.toLowerCase().includes(term)) {
                  subMatched = term;
                  break;
                }
              }
              if (subMatched) {
                console.log(`  -> FOUND in ${colName}/${id}/${subCol.id}/${subDoc.id} on term "${subMatched}"`);
                matchedDocs.push({
                  collection: `${colName}/${id}/${subCol.id}`,
                  id: subDoc.id,
                  matchedTerm: subMatched,
                  data: subData
                });
                if (subData.authorId) testAuthorIds.add(subData.authorId);
              }
            }
          }
        } catch (e) {
          // ignore subcollection errors
        }
      }
    } catch (err) {
      console.error(`Error scanning ${colName}:`, err.message);
    }
  }

  console.log(`\nIdentified ${testAuthorIds.size} potential test author IDs:`, Array.from(testAuthorIds));

  // If testAuthorIds found, search for all docs by these authorIds
  for (const authorId of testAuthorIds) {
    console.log(`\nSearching all documents by authorId: ${authorId}`);
    for (const colRef of collections) {
      const colName = colRef.id;
      try {
        const snap = await colRef.get();
        for (const docSnap of snap.docs) {
          const data = docSnap.data();
          if (data.authorId === authorId || data.userId === authorId || data.createdBy === authorId) {
            if (!matchedDocs.some(m => m.collection === colName && m.id === docSnap.id)) {
              console.log(`  -> Also found ${colName}/${docSnap.id} by authorId`);
              matchedDocs.push({
                collection: colName,
                id: docSnap.id,
                matchedTerm: `authorId_${authorId}`,
                data: data
              });
            }
          }
        }
      } catch (err) {}
    }
  }

  // Backup to JSON file
  const backupPath = path.resolve(process.cwd(), "test_signalements_backup.json");
  fs.writeFileSync(backupPath, JSON.stringify(matchedDocs, null, 2), "utf8");
  console.log(`\nBackup saved to ${backupPath} (${matchedDocs.length} items total).`);

  // Detailed summary of all matched docs
  console.log("\n=== FULL MATCHED DOCUMENTS LIST ===");
  matchedDocs.forEach((m, idx) => {
    const d = m.data;
    const title = d.title || d.caption || d.description || d.content || "(sans titre)";
    const author = d.authorPseudo || d.authorName || d.name || d.authorId || "(inconnu)";
    const date = d.createdAt || d.timestamp || d.updatedAt || "(sans date)";
    const mediaCount = Array.isArray(d.mediaUrls) ? d.mediaUrls.length : (d.mediaUrl ? 1 : (Array.isArray(d.media) ? d.media.length : 0));
    const commentsCount = d.commentsCount || (Array.isArray(d.comments) ? d.comments.length : 0);
    const likesCount = d.likesCount || (Array.isArray(d.likedBy) ? d.likedBy.length : 0);
    const dislikesCount = d.dislikesCount || (Array.isArray(d.dislikedBy) ? d.dislikedBy.length : 0);
    const confirmations = d.confirmationsCount || 0;
    const contestations = d.contestationsCount || 0;

    console.log(`\n[#${idx + 1}] Collection: ${m.collection} | ID: ${m.id}`);
    console.log(`    Titre / Contenu coupé: "${title.slice(0, 80)}"`);
    console.log(`    Auteur: ${author} (ID: ${d.authorId || d.userId || d.createdBy || 'N/A'})`);
    console.log(`    Badge/Niveau: ${d.authorLevel || 'N/A'}`);
    console.log(`    Date: ${date}`);
    console.log(`    Médias (${mediaCount}): ${d.mediaUrl || (d.mediaUrls ? d.mediaUrls.join(', ') : 'aucun')}`);
    console.log(`    Votes: ${likesCount} likes, ${dislikesCount} dislikes | ${confirmations} confs, ${contestations} conts`);
    console.log(`    Commentaires: ${commentsCount}`);
    console.log(`    Motif de match: "${m.matchedTerm}"`);
  });

  process.exit(0);
}

scan().catch(e => {
  console.error("FATAL:", e);
  process.exit(1);
});
