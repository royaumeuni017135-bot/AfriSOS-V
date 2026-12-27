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
import { 
  getFirestore, 
  initializeFirestore, 
  Firestore, 
  memoryLocalCache, 
  persistentLocalCache, 
  persistentMultipleTabManager 
} from 'firebase/firestore';

// 1. Configuration web Firebase publique de secours (valeurs client officielles du projet AfriSOS)
const PUBLIC_FIREBASE_FALLBACK = {
  apiKey: 'AIzaSyDMxtj-gAHaDFd3lqzgrFKEV9q1K0TufA0',
  authDomain: 'afri-3e790.firebaseapp.com',
  projectId: 'afri-3e790',
  storageBucket: 'afri-3e790.firebasestorage.app',
  messagingSenderId: '693925706167',
  appId: '1:693925706167:web:4eef3da8e38e76a6931032'
};

// 2. Détection du fichier de configuration généré par AI Studio s'il existe
let appletConfig: Record<string, any> = {};
try {
  const configs = import.meta.glob('/**/firebase-applet-config.json', { eager: true }) as Record<string, any>;
  const firstKey = Object.keys(configs)[0];
  if (firstKey && configs[firstKey]) {
    appletConfig = configs[firstKey].default || configs[firstKey] || {};
  }
} catch {
  // Repli silencieux si le fichier n'est pas présent
}

const getEnv = (key: string): string => {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env[key]) {
      return String(import.meta.env[key]).trim();
    }
  } catch {}
  try {
    if (typeof process !== 'undefined' && process.env && process.env[key]) {
      return String(process.env[key]).trim();
    }
  } catch {}
  try {
    if (typeof window !== 'undefined' && (window as any).env && (window as any).env[key]) {
      return String((window as any).env[key]).trim();
    }
  } catch {}
  return '';
};

function resolveConfigValue(envKey: string, configKey: keyof typeof PUBLIC_FIREBASE_FALLBACK): string {
  // Priorité 1 : Variable d'environnement (si définie et non vide)
  const envVal = getEnv(envKey);
  if (envVal && envVal !== '') {
    return envVal;
  }

  // Priorité 2 : Fichier firebase-applet-config.json (si présent)
  const appletVal = appletConfig[configKey];
  if (appletVal && typeof appletVal === 'string' && appletVal.trim() !== '') {
    return appletVal.trim();
  }

  // Priorité 3 : Valeurs publiques de secours
  return PUBLIC_FIREBASE_FALLBACK[configKey];
}

// Pendant les tests automatiques, on ne parle JAMAIS au vrai projet : identifiants factices (un projet « demo- » n'existe pas côté Google).
const IS_TEST_RUN = (() => { try { return Boolean((import.meta as any).env?.VITEST) || (import.meta as any).env?.MODE === 'test'; } catch { return false; } })();

const firebaseConfig = {
  apiKey: IS_TEST_RUN ? 'test-api-key-not-real' : resolveConfigValue('VITE_FIREBASE_API_KEY', 'apiKey'),
  // Sur le site officiel, la connexion Google affiche « afrisos.online » (les pages de connexion Firebase passent par notre serveur).
  authDomain: (typeof window !== 'undefined' && /^([a-z0-9-]+\.)?afrisos\.online$/.test(window.location.hostname))
    ? window.location.hostname
    : resolveConfigValue('VITE_FIREBASE_AUTH_DOMAIN', 'authDomain'),
  projectId: IS_TEST_RUN ? 'demo-afrisos-tests' : resolveConfigValue('VITE_FIREBASE_PROJECT_ID', 'projectId'),
  storageBucket: resolveConfigValue('VITE_FIREBASE_STORAGE_BUCKET', 'storageBucket'),
  messagingSenderId: resolveConfigValue('VITE_FIREBASE_MESSAGING_SENDER_ID', 'messagingSenderId'),
  appId: resolveConfigValue('VITE_FIREBASE_APP_ID', 'appId')
};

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

  // Initialize Firestore with persistent disk cache (IndexedDB) and multi-tab synchronization (V2.0 Offline)
  try {
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager()
      }),
      experimentalAutoDetectLongPolling: true
    });
  } catch (errCache) {
    console.warn('[Firebase] Persistent disk cache unavailable, falling back to memoryLocalCache:', errCache);
    try {
      db = initializeFirestore(app, {
        localCache: memoryLocalCache(),
        experimentalAutoDetectLongPolling: true
      });
    } catch {
      db = getFirestore(app);
    }
  }
} catch (err) {
  console.warn('[Firebase] Initialization warning:', err);
}

export const isFirebaseConfigured = Boolean(app && auth);

// Helper public d'inspection sécurisée de la configuration (sans afficher aucun secret)
export function getFirebaseConfigStatus() {
  return {
    apiKey: Boolean(firebaseConfig.apiKey) ? 'PRÉSENT' : 'VIDE',
    authDomain: Boolean(firebaseConfig.authDomain) ? 'PRÉSENT' : 'VIDE',
    projectId: Boolean(firebaseConfig.projectId) ? 'PRÉSENT' : 'VIDE',
    appId: Boolean(firebaseConfig.appId) ? 'PRÉSENT' : 'VIDE',
    storageBucket: Boolean(firebaseConfig.storageBucket) ? 'PRÉSENT' : 'VIDE',
    messagingSenderId: Boolean(firebaseConfig.messagingSenderId) ? 'PRÉSENT' : 'VIDE',
    isFirebaseConfigured: Boolean(isFirebaseConfigured),
    authInitialized: Boolean(auth)
  };
}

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
