import { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { getSessionToken, getLocalSession } from '../lib/local-auth.ts';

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
  dbUser?: DbUserRow;
}

export const requireAuth = async (req: AuthRequest,res:Response,next:NextFunction) => {
  res.set('Cache-Control','no-store');
  const token=getSessionToken(req.headers.authorization);
  if(!token) return res.status(401).json({error:'يرجى تسجيل الدخول.'});
  try {
    const id=await getLocalSession(token);
    if(!id) return res.status(401).json({error:'انتهت صلاحية الجلسة.'});
    const [user]=await db.select().from(users).where(eq(users.id,id)).limit(1);
    if(!user || !user.active || user.approvalStatus!=='approved') return res.status(403).json({error:'الحساب غير معتمد أو موقوف.'});
    req.dbUser=user;
    next();
  } catch {return res.status(503).json({error:'تعذر التحقق من الجلسة.'});}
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
