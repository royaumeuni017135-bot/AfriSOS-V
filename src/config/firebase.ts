import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { 
  getAuth, 
  GoogleAuthProvider, 
  OAuthProvider,
  Auth, 
  setPersistence, 
  browserLocalPersistence, 
  browserSessionPersistence, 
  inMemoryPersistence 
} from 'firebase/auth';
import { getFirestore, initializeFirestore, Firestore, memoryLocalCache } from 'firebase/firestore';

const env = (typeof import.meta !== 'undefined' && import.meta.env) ? import.meta.env : (process.env || {});

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || "AIzaSyDMxtj-gAHaDFd3lqzgrFKEV9q1K0TufA0",
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || "afri-3e790.firebaseapp.com",
  projectId: env.VITE_FIREBASE_PROJECT_ID || "afri-3e790",
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || "afri-3e790.firebasestorage.app",
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || "693925706167",
  appId: env.VITE_FIREBASE_APP_ID || "1:693925706167:web:4eef3da8e38e76a6931032"
};

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Firestore | undefined;

try {
  app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
  auth = getAuth(app);

  // Avoid IndexedDB "database is closing/hidden" issues in iframe previews by using session/memory persistence when running inside sandboxed frames
  try {
    const isIFrame = typeof window !== 'undefined' && (
      window.self !== window.top || 
      window.location.hostname.includes('run.app') || 
      window.location.hostname.includes('web.app') || 
      window.location.hostname.includes('firebaseapp.com')
    );
    const targetPersistence = isIFrame ? browserSessionPersistence : browserLocalPersistence;

    setPersistence(auth, targetPersistence).catch((err) => {
      console.warn('[Firebase Auth] Preferred persistence rejected, falling back...', err);
      if (auth) {
        setPersistence(auth, browserSessionPersistence).catch(() => {
          if (auth) setPersistence(auth, inMemoryPersistence).catch(() => {});
        });
      }
    });
  } catch (syncErr) {
    console.warn('[Firebase Auth] Synchronous error configuring persistence:', syncErr);
    if (auth) {
      setPersistence(auth, inMemoryPersistence).catch(() => {});
    }
  }

  // Initialize Firestore with memory cache and forced long-polling to guarantee connectivity and prevent "Database is closing/hidden" issues in sandboxed iframe previews
  try {
    db = initializeFirestore(app, {
      localCache: memoryLocalCache(),
      experimentalForceLongPolling: true
    });
  } catch {
    db = getFirestore(app);
  }
} catch (err) {
  console.warn('[Firebase] Initialization warning:', err);
}

export const isFirebaseConfigured = Boolean(app && auth);

export function isFirestore(database: any): database is Firestore {
  return !!(
    database &&
    typeof database === 'object' &&
    (database.type === 'firestore' || 
     database.type === 'firestore-lite' || 
     database.constructor?.name === 'Firestore' || 
     database.constructor?.name === 'FirebaseFirestore' ||
     (typeof database.app === 'object' && typeof database._databaseId === 'object'))
  );
}

export { auth, db };
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account'
});

export const appleProvider = new OAuthProvider('apple.com');
appleProvider.addScope('email');
appleProvider.addScope('name');
