import { initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  type Auth,
} from 'firebase/auth';

const requiredFirebaseEnv = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
} as const;

const missingFirebaseEnv = Object.entries(requiredFirebaseEnv)
  .filter(([, value]) => !value?.trim())
  .map(([key]) => `VITE_FIREBASE_${key.replace(/[A-Z]/g, (letter) => `_${letter}`).toUpperCase()}`);

export const firebaseConfigError = missingFirebaseEnv.length
  ? `إعداد Firebase للمعاينة غير مكتمل. المتغيرات الناقصة: ${missingFirebaseEnv.join(', ')}`
  : null;

export const firebaseProjectId = requiredFirebaseEnv.projectId?.trim() || null;

export const firebaseConfig: FirebaseOptions | null = firebaseConfigError
  ? null
  : {
      apiKey: requiredFirebaseEnv.apiKey,
      authDomain: requiredFirebaseEnv.authDomain,
      projectId: requiredFirebaseEnv.projectId,
      appId: requiredFirebaseEnv.appId,
      storageBucket: requiredFirebaseEnv.storageBucket,
      messagingSenderId: requiredFirebaseEnv.messagingSenderId,
    };

export let auth: Auth | null = null;
export let googleAuthProvider: GoogleAuthProvider | null = null;

if (firebaseConfig) {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);

  // Keep session persisted stably in IndexedDB/local browser storage so reloads never cause unexpected logouts
  void setPersistence(auth, browserLocalPersistence);

  googleAuthProvider = new GoogleAuthProvider();
  googleAuthProvider.setCustomParameters({
    prompt: 'select_account',
  });
}
