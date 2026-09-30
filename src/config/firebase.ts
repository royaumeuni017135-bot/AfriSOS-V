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
  apiKey: (import.meta.env?.VITE_FIREBASE_API_KEY as string) || '',
  authDomain: (import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN as string) || '',
  projectId: (import.meta.env?.VITE_FIREBASE_PROJECT_ID as string) || '',
  storageBucket: (import.meta.env?.VITE_FIREBASE_STORAGE_BUCKET as string) || '',
  messagingSenderId: (import.meta.env?.VITE_FIREBASE_MESSAGING_SENDER_ID as string) || '',
  appId: (import.meta.env?.VITE_FIREBASE_APP_ID as string) || ''
};

if (!firebaseConfig.apiKey) {
  console.warn('[Firebase] CRITICAL SECURITY WARNING: VITE_FIREBASE_API_KEY is missing from environment.');
}

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Firestore | undefined;

try {
  app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
  auth = getAuth(app);

  // Ensure session persistence is preserved across page reloads and PWA launches with robust fallbacks
  try {
    setPersistence(auth, browserLocalPersistence).catch((err) => {
      console.warn('[Firebase Auth] Local persistence unavailable, trying session persistence...', err);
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

  // Initialize Firestore with memory cache and auto-detect long-polling for WebViews and iframes
  try {
    db = initializeFirestore(app, {
      localCache: memoryLocalCache(),
      experimentalAutoDetectLongPolling: true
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
