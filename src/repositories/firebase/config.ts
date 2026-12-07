import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId: string;
}

export function readFirebaseEnvConfig(): FirebaseClientConfig {
  const env = import.meta.env;
  return {
    apiKey: String(env.VITE_FIREBASE_API_KEY ?? '').trim(),
    authDomain: String(env.VITE_FIREBASE_AUTH_DOMAIN ?? '').trim(),
    projectId: String(env.VITE_FIREBASE_PROJECT_ID ?? '').trim(),
    storageBucket: String(env.VITE_FIREBASE_STORAGE_BUCKET ?? '').trim(),
    messagingSenderId: String(env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '').trim(),
    appId: String(env.VITE_FIREBASE_APP_ID ?? '').trim(),
    firestoreDatabaseId: String(env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ?? '(default)').trim() || '(default)',
  };
}

export function isFirebaseConfigured(): boolean {
  const cfg = readFirebaseEnvConfig();
  return Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId);
}

let cachedServices: { app: FirebaseApp; auth: Auth; db: Firestore } | null = null;

export function getFirebaseServices(): { app: FirebaseApp; auth: Auth; db: Firestore } | null {
  if (!isFirebaseConfigured()) {
    return null;
  }
  if (cachedServices) {
    return cachedServices;
  }

  const cfg = readFirebaseEnvConfig();
  const app = getApps().length > 0 ? getApp() : initializeApp({
    apiKey: cfg.apiKey,
    authDomain: cfg.authDomain,
    projectId: cfg.projectId,
    storageBucket: cfg.storageBucket || undefined,
    messagingSenderId: cfg.messagingSenderId || undefined,
    appId: cfg.appId,
  });

  const auth = getAuth(app);
  const firestore =
    cfg.firestoreDatabaseId && cfg.firestoreDatabaseId !== '(default)'
      ? getFirestore(app, cfg.firestoreDatabaseId)
      : getFirestore(app);

  cachedServices = { app, auth, db: firestore };
  return cachedServices;
}
