import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { getFirebaseServices, isFirebaseConfigured } from './config';
import type { AuthUserSummary } from '@/src/types/finance';

function mapFirebaseUser(user: User): AuthUserSummary {
  return {
    mode: 'firebase',
    uid: user.uid,
    email: user.email,
    displayName: user.displayName || user.email || 'Authenticated User',
    emailVerified: user.emailVerified,
  };
}

export function subscribeToAuthState(
  onUserChange: (user: AuthUserSummary | null) => void
): () => void {
  const services = getFirebaseServices();
  if (!services) {
    onUserChange(null);
    return () => {};
  }

  return onAuthStateChanged(services.auth, (user) => {
    onUserChange(user ? mapFirebaseUser(user) : null);
  });
}

export async function signInWithEmail(email: string, password: string): Promise<AuthUserSummary> {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Firebase Authentication is not configured in your environment.');
  }
  const cred = await signInWithEmailAndPassword(services.auth, email, password);
  return mapFirebaseUser(cred.user);
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName: string
): Promise<AuthUserSummary> {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Firebase Authentication is not configured in your environment.');
  }
  const cred = await createUserWithEmailAndPassword(services.auth, email, password);
  if (displayName.trim()) {
    await updateProfile(cred.user, { displayName: displayName.trim() });
  }
  return mapFirebaseUser(cred.user);
}

export async function signInWithGoogle(): Promise<AuthUserSummary> {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Firebase Authentication is not configured in your environment.');
  }
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(services.auth, provider);
  return mapFirebaseUser(cred.user);
}

export async function requestPasswordReset(email: string): Promise<void> {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Firebase Authentication is not configured in your environment.');
  }
  await sendPasswordResetEmail(services.auth, email);
}

export async function signOutFirebase(): Promise<void> {
  const services = getFirebaseServices();
  if (!services || !isFirebaseConfigured()) return;
  await signOut(services.auth);
}
