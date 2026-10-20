import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, updateDoc } from 'firebase/firestore';
import * as fs from 'fs';
import * as path from 'path';

/**
 * SCRIPT DE RÉTRACTATION : Revoque tous les partages de position créés sans SOS
 * (ATTENTION : A lancer UNIQUEMENT après confirmation du Fondateur)
 */
async function revokeOrphanShares() {
  console.log("==================================================================");
  console.log("   RÉTRACTATION SOUVERAINE DES PARTAGES ORPHELINS (sharedLocations) ");
  console.log("==================================================================\n");

  const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    console.log("ℹ️ Aucun fichier firebase-applet-config.json trouvé.");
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

    let revokedCount = 0;

    for (const d of sharedSnap.docs) {
      const data = d.data();
      const shareId = d.id;
      const userId = data.userId || 'inconnu';
      const createdAt = data.createdAt || 'N/A';
      const currentStatus = data.status || 'ACTIVE';

      if (currentStatus === 'REVOKED') continue;

      const shareTime = new Date(createdAt).getTime();

      const matchingSos = sosList.find(sos => {
        if (sos.userId !== userId && sos.createdById !== userId) return false;
        const sosTime = new Date(sos.createdAt || sos.updatedAt).getTime();
        return Math.abs(sosTime - shareTime) <= 5 * 60 * 1000;
      });

      if (!matchingSos) {
        console.log(`🔒 Rétractation de sharedLocations/${shareId} (userId: ${userId}, status: ${currentStatus} -> REVOKED)`);
        await updateDoc(doc(db, 'sharedLocations', shareId), {
          status: 'REVOKED',
          updatedAt: new Date().toISOString(),
          revokedReason: 'Orphan share created before active SOS trigger'
        });
        revokedCount++;
      }
    }

    console.log(`\n✅ ${revokedCount} partage(s) orphelin(s) passé(s) au statut REVOKED.`);

  } catch (e: any) {
    console.error("❌ Erreur lors de la révocation des sharedLocations :", e?.message || e);
  }
}

revokeOrphanShares().catch(console.error);
