import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";

dotenv.config();

function initializeFirebaseAdmin() {
  const serviceAccountEnv = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (serviceAccountEnv && serviceAccountEnv.trim()) {
    try {
      let serviceAccount: any;
      try {
        serviceAccount = JSON.parse(serviceAccountEnv);
      } catch {
        const cleaned = serviceAccountEnv.replace(/\\n/g, '\n');
        serviceAccount = JSON.parse(cleaned);
      }

      if (serviceAccount && serviceAccount.private_key && typeof serviceAccount.private_key === 'string') {
        serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
      }

      if (getApps().length === 0) {
        initializeApp({
          credential: cert(serviceAccount),
          projectId: serviceAccount.project_id
        });
      }
      return getFirestore();
    } catch (err) {
      console.error("[Firebase Admin] Erreur lors de l'initialisation via FIREBASE_SERVICE_ACCOUNT.");
    }
  }

  // Fallback to project ID
  const targetProjectId = process.env.VITE_FIREBASE_PROJECT_ID || "afri-3e790";
  if (getApps().length === 0) {
    initializeApp({
      projectId: targetProjectId
    });
  }
  return getFirestore();
}

async function runAudit() {
  const db = initializeFirebaseAdmin();

  console.log("==================================================================");
  console.log("   AUDIT SOUVERAIN (LECTURE SEULE) : ANALYSE DES PARTAGES ORPHELINS   ");
  console.log("==================================================================\n");

  try {
    const sharedSnap = await db.collection('sharedLocations').get();
    const sosSnap = await db.collection('sosAlerts').get();

    const sosAlerts: any[] = [];
    sosSnap.forEach(doc => {
      const data = doc.data();
      sosAlerts.push({
        id: doc.id,
        userId: data.userId || data.createdById,
        createdAt: data.createdAt || data.updatedAt
      });
    });

    let orphanCount = 0;
    let totalCount = sharedSnap.size;
    const orphans: any[] = [];

    sharedSnap.forEach(doc => {
      const data = doc.data();
      const userId = data.userId;
      const createdAt = data.createdAt;

      if (!createdAt || !userId) {
        orphanCount++;
        orphans.push({
          id: doc.id,
          userId: userId || 'N/A',
          createdAt: createdAt || 'N/A',
          reason: 'Missing userId or createdAt'
        });
        return;
      }

      const shareTime = new Date(createdAt).getTime();

      // Find matching SOS: same userId and time within ± 5 minutes
      const hasMatchingSos = sosAlerts.some(sos => {
        if (sos.userId !== userId) return false;
        const sosTime = new Date(sos.createdAt).getTime();
        return Math.abs(shareTime - sosTime) <= 5 * 60 * 1000;
      });

      if (!hasMatchingSos) {
        orphanCount++;
        orphans.push({
          id: doc.id,
          userId,
          createdAt,
          status: data.status
        });
      }
    });

    console.log(`📊 Total de sharedLocations : ${totalCount}`);
    console.log(`📊 Partages orphelins détectés : ${orphanCount}\n`);

    if (orphans.length > 0) {
      console.log("📅 Liste des partages orphelins :");
      console.table(orphans);
    } else {
      console.log("✅ Aucun partage orphelin détecté.");
    }

  } catch (err: any) {
    console.error("❌ Échec de l'audit :", err.message);
  }
}

runAudit().catch(console.error);
