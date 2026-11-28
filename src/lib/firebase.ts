import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export type DatabaseConnectivityState = 'checking' | 'connected' | 'offline';

let connectionListeners: Array<(state: DatabaseConnectivityState) => void> = [];
let currentConnectivityState: DatabaseConnectivityState = 'checking';

export function subscribeConnectivity(
  listener: (state: DatabaseConnectivityState) => void
): () => void {
  connectionListeners.push(listener);
  listener(currentConnectivityState);
  return () => {
    connectionListeners = connectionListeners.filter((l) => l !== listener);
  };
}

function updateConnectivity(state: DatabaseConnectivityState) {
  currentConnectivityState = state;
  connectionListeners.forEach((l) => l(state));
}

export async function testConnection(): Promise<DatabaseConnectivityState> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    updateConnectivity('connected');
    return 'connected';
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      updateConnectivity('offline');
      return 'offline';
    }
    // Missing document or server response still confirms reachable Firestore backend
    updateConnectivity('connected');
    return 'connected';
  }
}

void testConnection();

export async function signInWithGoogleCloudAccount(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutCloudAccount(): Promise<void> {
  await signOut(auth);
}
