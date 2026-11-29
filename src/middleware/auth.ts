import { NextFunction, Request, Response } from 'express';
import { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { withTransientRetry } from '../db/repository.ts';
import { users } from '../db/schema.ts';

export interface DbUserRow {
  id: number;
  uid: string;
  fullName: string;
  username: string;
  email: string;
  role: string;
  department: string;
  requestedRole: string | null;
  approvalStatus: string;
  active: boolean;
  lastActive: string;
}

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: DbUserRow;
}

const BOOTSTRAP_ADMIN_EMAIL =
  process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase() || 'stvd43@gmail.com';

export async function getOrCreateAuthenticatedUser(decoded: DecodedIdToken): Promise<DbUserRow> {
  const email = (decoded.email ?? `${decoded.uid}@hospital.local`).toLowerCase();
  const displayName = decoded.name || email.split('@')[0];
  const username = email.split('@')[0];

  try {
    return await withTransientRetry(async () => {
      const existingByUid = await db
        .select()
        .from(users)
        .where(eq(users.uid, decoded.uid))
        .limit(1);

      if (existingByUid[0]) {
        return existingByUid[0];
      }

      // Check if an account with the same email already exists (e.g., pre-provisioned by System Admin)
      const existingByEmail = await db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);

      if (existingByEmail[0]) {
        const updated = await db
          .update(users)
          .set({ uid: decoded.uid, lastActive: 'نشط الآن' })
          .where(eq(users.id, existingByEmail[0].id))
          .returning();
        return updated[0];
      }

      // Check if any admin user exists yet
      const existingAdmins = await db
        .select()
        .from(users)
        .where(eq(users.role, 'admin'))
        .limit(1);

      const isBootstrapAdmin =
        email === BOOTSTRAP_ADMIN_EMAIL || existingAdmins.length === 0;

      const inserted = await db
        .insert(users)
        .values({
          uid: decoded.uid,
          fullName: displayName,
          username,
          email,
          role: isBootstrapAdmin ? 'admin' : 'doctor',
          department: isBootstrapAdmin ? 'تقنية المعلومات والحوكمة' : 'بانتظار التعيين',
          requestedRole: isBootstrapAdmin ? 'admin' : 'doctor',
          approvalStatus: isBootstrapAdmin ? 'approved' : 'pending',
          active: true,
          lastActive: 'نشط الآن',
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: { lastActive: 'نشط الآن' },
        })
        .returning();

      return inserted[0];
    });
  } catch (error) {
    console.error('Failed to sync authenticated user with PostgreSQL:', error);
    throw new Error('تعذر التحقق من بيانات المستخدم في قاعدة البيانات.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'غير مصرح: يرجى تسجيل الدخول أولاً.' });
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.user = decodedToken;
    req.dbUser = await getOrCreateAuthenticatedUser(decodedToken);
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'انتهت صلاحية الجلسة أو الرمز غير صالح.' });
  }
};

export const requireApproved = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.dbUser || req.dbUser.approvalStatus !== 'approved' || !req.dbUser.active) {
    return res.status(403).json({
      error: 'الحساب بانتظار اعتماد مدير النظام أو غير مفعّل.',
      approvalStatus: req.dbUser?.approvalStatus ?? 'pending',
    });
  }
  next();
};
