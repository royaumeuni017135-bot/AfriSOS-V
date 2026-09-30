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

const getEnv = (key: string): string => {
  // 1. Try Vite's import.meta.env (Client-side)
  if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env[key]) {
    return import.meta.env[key] as string;
  }
  // 2. Try Node's process.env (Server-side / fallback)
  if (typeof process !== 'undefined' && process.env && process.env[key]) {
    return process.env[key] as string;
  }
  // 3. Try window.env (Injection fallback if applicable)
  if (typeof window !== 'undefined' && (window as any).env && (window as any).env[key]) {
    return (window as any).env[key] as string;
  }
  return '';
};

const firebaseConfig = {
  apiKey: getEnv('VITE_FIREBASE_API_KEY'),
  authDomain: getEnv('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: getEnv('VITE_FIREBASE_PROJECT_ID'),
  storageBucket: getEnv('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: getEnv('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: getEnv('VITE_FIREBASE_APP_ID')
};

if (!firebaseConfig.apiKey) {
  console.warn('[Firebase] CRITICAL SECURITY WARNING: VITE_FIREBASE_API_KEY is missing from environment.', {
    configKeys: Object.keys(firebaseConfig),
    hasApiKey: Boolean(firebaseConfig.apiKey),
    metaEnvExists: typeof import.meta !== 'undefined' && Boolean(import.meta.env)
  });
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
