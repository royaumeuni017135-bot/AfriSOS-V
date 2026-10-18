import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

dotenv.config();

function initFirebaseAdmin() {
  if (getApps().length > 0) {
    return getAuth();
  }

  const serviceAccountEnv = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (serviceAccountEnv && serviceAccountEnv.trim()) {
    let serviceAccount: any;
    try {
      serviceAccount = JSON.parse(serviceAccountEnv);
    } catch {
      serviceAccount = JSON.parse(serviceAccountEnv.replace(/\\n/g, '\n'));
    }
    if (serviceAccount?.private_key && typeof serviceAccount.private_key === 'string') {
      serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
    }
    initializeApp({
      credential: cert(serviceAccount),
      projectId: serviceAccount.project_id || process.env.VITE_FIREBASE_PROJECT_ID
    });
    return getAuth();
  }

  let projectId = process.env.VITE_FIREBASE_PROJECT_ID;
  if (!projectId) {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const cfg = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      projectId = cfg.projectId;
    }
  }

  initializeApp({ projectId: projectId || 'afri-3e790' });
  return getAuth();
}

async function main() {
  const uid = process.argv[2]?.trim();
  if (!uid) {
    console.error('Usage: npx tsx scripts/setSupremeFounder.ts <FIREBASE_UID>');
    process.exit(1);
  }

  const adminAuth = initFirebaseAdmin();
  const userRecord = await adminAuth.getUser(uid);
  const existingClaims = userRecord.customClaims || {};

  const updatedClaims = {
    ...existingClaims,
    supremeFounder: true
  };

  await adminAuth.setCustomUserClaims(uid, updatedClaims);
  console.log(`[setSupremeFounder] Claim { supremeFounder: true } attribué avec succès à l'UID : ${uid}`);
  process.exit(0);
}

main().catch((err) => {
  console.error('[setSupremeFounder] Erreur :', err?.message || err);
  process.exit(1);
});
