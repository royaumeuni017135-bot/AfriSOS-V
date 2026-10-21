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

async function revokeOrphans() {
  const db = initializeFirebaseAdmin();
  const args = process.argv.slice(2);
  const isApply = args.includes('--apply');

  console.log("==================================================================");
  console.log("   RÉTRACTATION DES PARTAGES ORPHELINS (firebase-admin)           ");
  console.log(`   MODE : ${isApply ? '⚠️ APPLICATION RÉELLE' : '🔍 DRY-RUN (Simulation)'} `);
  console.log("==================================================================\n");

  try {
    const sharedSnap = await db.collection('sharedLocations').get();
    const sosSnap = await db.collection('sosAlerts').get();

    const sosAlerts: any[] = [];
    sosSnap.forEach(doc => {
      const data = doc.data();
      sosAlerts.push({
        userId: data.userId || data.createdById,
        createdAt: data.createdAt || data.updatedAt
      });
    });

    let revokedCount = 0;

    for (const doc of sharedSnap.docs) {
      const data = doc.data();
      const userId = data.userId;
      const createdAt = data.createdAt;

      if (data.status === 'REVOKED') continue;

      let shouldRevoke = false;
      let reason = "";

      if (!createdAt || !userId) {
        shouldRevoke = true;
        reason = "Missing userId or createdAt";
      } else {
        const shareTime = new Date(createdAt).getTime();
        const hasMatchingSos = sosAlerts.some(sos => {
          if (sos.userId !== userId) return false;
          const sosTime = new Date(sos.createdAt).getTime();
          return Math.abs(shareTime - sosTime) <= 5 * 60 * 1000;
        });
        if (!hasMatchingSos) {
          shouldRevoke = true;
          reason = "No matching SOS alert found (±5min window)";
        }
      }

      if (shouldRevoke) {
        console.log(`${isApply ? '🔒 REVOCATION' : '👀 POTENTIELLE REVOCATION'} : sharedLocations/${doc.id} (User: ${userId}, Date: ${createdAt}, Reason: ${reason})`);
        
        if (isApply) {
          await doc.ref.update({
            status: 'REVOKED',
            updatedAt: new Date().toISOString(),
            revokedBy: 'system-cleanup-script',
            revokedReason: reason
          });
        }
        revokedCount++;
      }
    }

    console.log(`\n✅ Opération terminée.`);
    console.log(`📊 Nombre de documents ${isApply ? 'révoqués' : 'identifiés'} : ${revokedCount}`);

    if (!isApply && revokedCount > 0) {
      console.log("\n💡 Relancez avec l'option --apply pour effectuer les modifications en base.");
    }

  } catch (err: any) {
    console.error("❌ Échec de l'opération :", err.message);
  }
}

revokeOrphans().catch(console.error);
