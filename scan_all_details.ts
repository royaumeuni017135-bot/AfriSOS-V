import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs } from 'firebase/firestore';
import * as fs from 'fs';
import * as path from 'path';

const firebaseConfig = {
  apiKey: 'AIzaSyDMxtj-gAHaDFd3lqzgrFKEV9q1K0TufA0',
  authDomain: 'afri-3e790.firebaseapp.com',
  projectId: 'afri-3e790',
  storageBucket: 'afri-3e790.firebasestorage.app',
  messagingSenderId: '693925706167',
  appId: '1:693925706167:web:4eef3da8e38e76a6931032'
};

async function scanAll() {
  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);

  console.log('=== SCANNING FIRESTORE COLLECTIONS ===');

  const collections = ['publications', 'incidents', 'alerts'];
  const allDocsByCol: Record<string, any[]> = {};
  const matchedDocs: any[] = [];
  const testAuthorIds = new Set<string>();

  for (const colName of collections) {
    try {
      const snap = await getDocs(collection(db, colName));
      console.log(`Collection [${colName}]: ${snap.size} documents fetched.`);
      const list: any[] = [];
      snap.forEach(d => {
        const data = d.data();
        list.push({ id: d.id, ...data });
      });
      allDocsByCol[colName] = list;
    } catch (e: any) {
      console.error(`Error reading ${colName}:`, e.message);
      allDocsByCol[colName] = [];
    }
  }

  // Find any doc containing "test signalement" or "test" in title/caption/description
  for (const colName of Object.keys(allDocsByCol)) {
    for (const doc of allDocsByCol[colName]) {
      const fullText = [
        doc.id,
        doc.title || '',
        doc.caption || '',
        doc.description || '',
        doc.content || '',
        doc.text || '',
        doc.authorName || '',
        doc.authorPseudo || ''
      ].join(' ').toLowerCase();

      if (fullText.includes('test signalement') || fullText.includes('test-signalement') || fullText.includes('palmerale') || fullText.includes('riviera 3 avec 3 photos')) {
        matchedDocs.push({
          collection: colName,
          id: doc.id,
          data: doc,
          matchedOn: 'text_match'
        });
        if (doc.authorId) {
          testAuthorIds.add(doc.authorId);
        }
      }
    }
  }

  console.log(`\nIdentified ${testAuthorIds.size} test author IDs:`, Array.from(testAuthorIds));

  // If author IDs found, check for other docs by this author
  if (testAuthorIds.size > 0) {
    for (const colName of Object.keys(allDocsByCol)) {
      for (const doc of allDocsByCol[colName]) {
        if (doc.authorId && testAuthorIds.has(doc.authorId)) {
          if (!matchedDocs.some(m => m.collection === colName && m.id === doc.id)) {
            matchedDocs.push({
              collection: colName,
              id: doc.id,
              data: doc,
              matchedOn: `authorId_${doc.authorId}`
            });
          }
        }
      }
    }
  }

  // Backup file
  const backupFile = path.resolve(process.cwd(), 'test_signalements_backup.json');
  fs.writeFileSync(backupFile, JSON.stringify(matchedDocs, null, 2), 'utf8');
  console.log(`\nLocal JSON backup saved: ${backupFile} (${matchedDocs.length} items)\n`);

  console.log('=== MATCHED DOCUMENTS DETAILS ===');
  matchedDocs.forEach((m, i) => {
    const d = m.data;
    console.log(`\n[#${i + 1}] Collection: ${m.collection} | ID: ${m.id}`);
    console.log(`  Title: "${d.title || d.caption || d.description || ''}"`);
    console.log(`  Caption: "${d.caption || ''}"`);
    console.log(`  Description: "${d.description || ''}"`);
    console.log(`  Author: "${d.authorPseudo || d.authorName || ''}" (ID: ${d.authorId || ''})`);
    console.log(`  Author Level: "${d.authorLevel || ''}"`);
    console.log(`  Author Avatar: "${d.authorAvatar || ''}"`);
    console.log(`  Created At: "${d.createdAt || d.timestamp || ''}"`);
    console.log(`  Media Type: "${d.mediaType || ''}"`);
    console.log(`  Media URL: "${d.mediaUrl || ''}"`);
    if (d.mediaUrls) console.log(`  Media URLs:`, d.mediaUrls);
    console.log(`  Likes: ${d.likesCount ?? (d.likedBy ? d.likedBy.length : 0)} | Dislikes: ${d.dislikesCount ?? (d.dislikedBy ? d.dislikedBy.length : 0)}`);
    console.log(`  Confirmations: ${d.confirmationsCount ?? 0} | Contestations: ${d.contestationsCount ?? 0}`);
    console.log(`  Comments Count: ${d.commentsCount ?? (d.comments ? d.comments.length : 0)}`);
    console.log(`  Status: ${d.status || ''}`);
    console.log(`  IncidentId: ${d.incidentId || ''} | emergencyEventId: ${d.emergencyEventId || ''}`);
  });

  console.log('\n=== ALL PUBLICATIONS IN DB (SUMMARY) ===');
  (allDocsByCol['publications'] || []).forEach(p => {
    console.log(`PUB: ${p.id} | Title: "${(p.title || p.caption || '').slice(0, 40)}" | Author: ${p.authorPseudo || p.authorName} (${p.authorId}) | Created: ${p.createdAt}`);
  });

  console.log('\n=== ALL INCIDENTS IN DB (SUMMARY) ===');
  (allDocsByCol['incidents'] || []).forEach(inc => {
    console.log(`INC: ${inc.id} | Title: "${(inc.title || '').slice(0, 40)}" | Author: ${inc.authorPseudo || inc.authorName} (${inc.authorId}) | Created: ${inc.createdAt}`);
  });

  process.exit(0);
}

scanAll().catch(e => {
  console.error(e);
  process.exit(1);
});
