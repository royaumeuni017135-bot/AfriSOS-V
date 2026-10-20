import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs } from 'firebase/firestore';
import * as fs from 'fs';
import * as path from 'path';

async function runAudit() {
  console.log("==================================================================");
  console.log("   AUDIT LECTURE SEULE : ANALYSE DES PARTAGES DE POSITION (sharedLocations)   ");
  console.log("==================================================================\n");

  const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    console.log("ℹ️ Aucun fichier firebase-applet-config.json configuré.");
    return;
  }

  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const app = initializeApp(config);
  const db = getFirestore(app, config.firestoreDatabaseId);

  try {
    const sharedSnap = await getDocs(collection(db, 'sharedLocations'));
    const sosSnap = await getDocs(collection(db, 'sosAlerts'));

    const sosList: any[] = [];
    sosSnap.forEach(d => sosList.push({ id: d.id, ...d.data() }));

    let validCount = 0;
    let orphanCount = 0;
    const auditResults: any[] = [];

    sharedSnap.forEach(d => {
      const data = d.data();
      const shareId = d.id;
      const userId = data.userId || 'inconnu';
      const createdAt = data.createdAt || 'N/A';
      const status = data.status || 'N/A';
      const expiresAt = data.expiresAt || 'N/A';

      const shareTime = new Date(createdAt).getTime();

      const matchingSos = sosList.find(sos => {
        if (sos.userId !== userId && sos.createdById !== userId) return false;
        const sosTime = new Date(sos.createdAt || sos.updatedAt).getTime();
        return Math.abs(sosTime - shareTime) <= 5 * 60 * 1000;
      });

      const isOrphan = !matchingSos;
      if (isOrphan) orphanCount++;
      else validCount++;

      auditResults.push({
        shareId,
        userId,
        createdAt,
        status,
        expiresAt,
        hasMatchingSos: !isOrphan
      });
    });

    console.log(`📊 Total sharedLocations : ${sharedSnap.size}`);
    console.log(`📊 Total sosAlerts : ${sosList.length}\n`);
    console.table(auditResults);

    console.log("\n------------------------------------------------------------------");
    console.log(`🟢 Partages avec SOS réel associé : ${validCount}`);
    console.log(`🔴 Partages orphelins (sans SOS associé) : ${orphanCount}`);
    console.log("------------------------------------------------------------------\n");

  } catch (e: any) {
    console.error("❌ Erreur de lecture Firestore :", e?.message || e);
  }
}

runAudit().catch(console.error);
