import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import * as fs from 'fs';
import * as path from 'path';

function getAdminDb() {
  if (getApps().length === 0) {
    const rawSa = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!rawSa) throw new Error('Missing FIREBASE_SERVICE_ACCOUNT');
    let sa = JSON.parse(rawSa);
    if (sa.private_key) sa.private_key = sa.private_key.replace(/\\n/g, '\n');
    initializeApp({ credential: cert(sa) });
  }
  return getFirestore();
}

interface MatchRecord {
  collection: string;
  docId: string;
  fieldPath: string;
  type: 'google_photo' | 'data_image';
  preview: string;
  fullData: any;
}

function scanObject(
  obj: any, 
  currentPath: string, 
  onMatch: (fieldPath: string, type: 'google_photo' | 'data_image', val: string) => void
) {
  if (obj === null || obj === undefined) return;

  if (typeof obj === 'string') {
    const lower = obj.toLowerCase();
    if (lower.includes('lh3.googleusercontent.com') || lower.includes('googleusercontent.com')) {
      onMatch(currentPath, 'google_photo', obj);
    } else if (lower.startsWith('data:image')) {
      onMatch(currentPath, 'data_image', obj);
    }
    return;
  }

  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => {
      scanObject(item, `${currentPath}[${idx}]`, onMatch);
    });
    return;
  }

  if (typeof obj === 'object') {
    for (const key of Object.keys(obj)) {
      const nextPath = currentPath ? `${currentPath}.${key}` : key;
      scanObject(obj[key], nextPath, onMatch);
    }
  }
}

async function runFullScan() {
  console.log('[Anonymity Scan] Démarrage du scan exhaustif de Firestore avec firebase-admin...');
  const db = getAdminDb();
  const rootCollections = await db.listCollections();

  console.log(`[Anonymity Scan] ${rootCollections.length} collections racines détectées.`);

  const matches: MatchRecord[] = [];
  const statsByCollection: Record<string, { totalDocs: number; matchesCount: number; fields: Record<string, number> }> = {};

  for (const col of rootCollections) {
    const colName = col.id;
    statsByCollection[colName] = { totalDocs: 0, matchesCount: 0, fields: {} };

    const snapshot = await col.get();
    statsByCollection[colName].totalDocs = snapshot.size;

    for (const doc of snapshot.docs) {
      const data = doc.data();
      const docMatches: Array<{ fieldPath: string; type: 'google_photo' | 'data_image'; preview: string }> = [];

      scanObject(data, '', (fieldPath, type, val) => {
        const preview = val.length > 70 ? `${val.substring(0, 67)}...` : val;
        docMatches.push({ fieldPath, type, preview });

        statsByCollection[colName].fields[fieldPath] = (statsByCollection[colName].fields[fieldPath] || 0) + 1;
        statsByCollection[colName].matchesCount++;
      });

      if (docMatches.length > 0) {
        docMatches.forEach(m => {
          matches.push({
            collection: colName,
            docId: doc.id,
            fieldPath: m.fieldPath,
            type: m.type,
            preview: m.preview,
            fullData: data
          });
        });
      }

      // Scanner les sous-collections du document (ex: publications/{id}/comments)
      try {
        const subCollections = await doc.ref.listCollections();
        for (const subCol of subCollections) {
          const subColName = `${colName}/${doc.id}/${subCol.id}`;
          if (!statsByCollection[subColName]) {
            statsByCollection[subColName] = { totalDocs: 0, matchesCount: 0, fields: {} };
          }
          const subSnap = await subCol.get();
          statsByCollection[subColName].totalDocs = subSnap.size;

          for (const subDoc of subSnap.docs) {
            const subData = subDoc.data();
            scanObject(subData, '', (fieldPath, type, val) => {
              const preview = val.length > 70 ? `${val.substring(0, 67)}...` : val;
              matches.push({
                collection: subColName,
                docId: subDoc.id,
                fieldPath,
                type,
                preview,
                fullData: subData
              });
              statsByCollection[subColName].fields[fieldPath] = (statsByCollection[subColName].fields[fieldPath] || 0) + 1;
              statsByCollection[subColName].matchesCount++;
            });
          }
        }
      } catch (err: any) {
        console.warn(`[Anonymity Scan] Sous-collections ignorées pour ${colName}/${doc.id}:`, err?.message);
      }
    }
  }

  // 1. Sauvegarde locale (export JSON) de tous les documents concernés
  const backupDir = path.resolve(process.cwd(), 'backups');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const backupFilePath = path.join(backupDir, 'anonymity_backup_2026-10-21.json');
  fs.writeFileSync(backupFilePath, JSON.stringify({
    timestamp: new Date().toISOString(),
    totalMatches: matches.length,
    matches
  }, null, 2), 'utf-8');

  console.log(`\n======================================================`);
  console.log(`[Sauvegarde locale] Export JSON enregistré : ${backupFilePath}`);
  console.log(`Total d'occurrences trouvées : ${matches.length}`);
  console.log(`======================================================\n`);

  console.log('--- RÉSUMÉ PAR COLLECTION ET PAR CHAMP ---');
  for (const [colName, info] of Object.entries(statsByCollection)) {
    if (info.matchesCount > 0) {
      console.log(`Collection: ${colName} (Docs: ${info.totalDocs}, Occurrences: ${info.matchesCount})`);
      for (const [field, cnt] of Object.entries(info.fields)) {
        console.log(`  └─ Champ: "${field}" -> ${cnt} occurrence(s)`);
      }
    }
  }

  return { backupFilePath, matches, statsByCollection };
}

runFullScan().then(() => {
  process.exit(0);
}).catch(err => {
  console.error('[Anonymity Scan] Fatal error:', err);
  process.exit(1);
});
