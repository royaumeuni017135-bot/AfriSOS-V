import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getAuth, Auth } from "firebase-admin/auth";
import { getFirestore, Firestore } from "firebase-admin/firestore";

let adminDb: Firestore;
let adminAuth: Auth;

if (getApps().length === 0) {
  const serviceAccountEnv = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (serviceAccountEnv && serviceAccountEnv.trim()) {
    try {
      let serviceAccount: any;
      try {
        serviceAccount = JSON.parse(serviceAccountEnv);
      } catch {
        // Gère les \n échappés dans la variable d'environnement
        const cleaned = serviceAccountEnv.replace(/\\n/g, "\n");
        serviceAccount = JSON.parse(cleaned);
      }

      if (serviceAccount && serviceAccount.private_key && typeof serviceAccount.private_key === "string") {
        serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, "\n");
      }

      initializeApp({
        credential: cert(serviceAccount),
        projectId: serviceAccount.project_id || process.env.VITE_FIREBASE_PROJECT_ID
      });
    } catch (err) {
      console.error("[Firebase Admin] Erreur lors du parsing de FIREBASE_SERVICE_ACCOUNT:", err);
      const targetProjectId = process.env.VITE_FIREBASE_PROJECT_ID || "afri-3e790";
      initializeApp({ projectId: targetProjectId });
    }
  } else {
    const targetProjectId = process.env.VITE_FIREBASE_PROJECT_ID || "afri-3e790";
    initializeApp({ projectId: targetProjectId });
  }
}

adminDb = getFirestore();
adminAuth = getAuth();

export { adminDb, adminAuth };
