import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../src/lib/firebase-admin.ts';
import { db } from '../src/db/index.ts';
import { users } from '../src/db/schema.ts';

const adminEmail =
  process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase() ||
  process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase() ||
  'admin@example.com';
const syncOnly = process.argv.includes('--sync-only');

function temporaryPassword() {
  return `Mcr-${randomBytes(12).toString('base64url')}!`;
}

async function upsertUser(firebaseUser: {
  uid: string;
  email?: string;
  displayName?: string;
}) {
  const email = firebaseUser.email?.trim().toLowerCase();
  if (!email) return;

  const isAdmin = email === adminEmail;
  const fullName = firebaseUser.displayName?.trim() || email.split('@')[0];
  await db
    .insert(users)
    .values({
      uid: firebaseUser.uid,
      fullName,
      username: email.split('@')[0],
      email,
      role: isAdmin ? 'admin' : 'doctor',
      department: isAdmin ? 'تقنية المعلومات والحوكمة' : 'بانتظار التعيين',
      requestedRole: isAdmin ? 'admin' : 'doctor',
      approvalStatus: isAdmin ? 'approved' : 'pending',
      active: true,
      lastActive: 'مزامنة أولية',
    })
    .onConflictDoUpdate({
      target: users.email,
      set: {
        uid: firebaseUser.uid,
        fullName,
        role: isAdmin ? 'admin' : undefined,
        requestedRole: isAdmin ? 'admin' : undefined,
        approvalStatus: isAdmin ? 'approved' : undefined,
        active: true,
        lastActive: 'مزامنة أولية',
      },
    });
}

async function main() {
  if (!adminAuth) {
    throw new Error(
      'إعداد Firebase Admin غير مكتمل. شغّل seed-admin فقط بعد توفير FIREBASE_PROJECT_ID وFIREBASE_CLIENT_EMAIL وFIREBASE_PRIVATE_KEY.'
    );
  }

  if (!syncOnly) {
    let firebaseUser;
    try {
      firebaseUser = await adminAuth.getUserByEmail(adminEmail);
    } catch (error: any) {
      if (error?.code !== 'auth/user-not-found') throw error;
      const password = process.env.SEED_ADMIN_PASSWORD || temporaryPassword();
      firebaseUser = await adminAuth.createUser({
        email: adminEmail,
        password,
        displayName: process.env.SEED_ADMIN_NAME || 'مدير النظام',
        emailVerified: false,
      });
      console.log(`SEED_ADMIN_EMAIL=${adminEmail}`);
      console.log(`SEED_ADMIN_PASSWORD=${password}`);
      console.log('احفظ كلمة المرور الآن؛ لن يتم تخزينها في المستودع.');
    }
    await upsertUser(firebaseUser);
    console.log(`تمت تهيئة مدير النظام: ${adminEmail}`);
  }

  let nextPageToken: string | undefined;
  let count = 0;
  do {
    const page = await adminAuth.listUsers(1000, nextPageToken);
    for (const firebaseUser of page.users) {
      await upsertUser(firebaseUser);
      count += 1;
    }
    nextPageToken = page.pageToken;
  } while (nextPageToken);

  console.log(`تمت مزامنة ${count} مستخدم(ين) من Firebase إلى PostgreSQL.`);
}

main().catch((error) => {
  console.error('تعذر تنفيذ seed/sync للمستخدمين:', error?.message || error);
  process.exitCode = 1;
});
