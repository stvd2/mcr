import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Keep session persisted stably in IndexedDB/local browser storage so reloads never cause unexpected logouts
setPersistence(auth, browserLocalPersistence).catch(() => {
  // Ignore persistence configuration errors in restricted environments
});

export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({
  prompt: 'select_account',
});
