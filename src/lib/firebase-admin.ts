import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';

const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n').trim();

const missingFirebaseAdminEnv = [
  !projectId && 'FIREBASE_PROJECT_ID',
  !clientEmail && 'FIREBASE_CLIENT_EMAIL',
  !privateKey && 'FIREBASE_PRIVATE_KEY',
].filter(Boolean) as string[];

export const firebaseAdminConfigError = missingFirebaseAdminEnv.length
  ? `إعداد Firebase Admin غير مكتمل. المتغيرات الناقصة: ${missingFirebaseAdminEnv.join(', ')}`
  : null;

export let adminAuth: Auth | null = null;

if (!firebaseAdminConfigError) {
  try {
    const app = getApps()[0] ?? initializeApp({
      credential: cert({ projectId: projectId!, clientEmail: clientEmail!, privateKey: privateKey! }),
      projectId: projectId!,
    });
    adminAuth = getAuth(app);
  } catch (error) {
    console.error('Failed to initialize Firebase Admin:', error);
  }
}

export const firebaseAdminProjectId = projectId || null;
