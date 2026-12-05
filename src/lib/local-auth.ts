import { createHash, randomBytes } from 'node:crypto';
import { Router } from 'express';
import { createPool } from '../db/index.ts';
import { verifyPassword } from './local-password.ts';

const pool = createPool();
const digest = (token:string) => createHash('sha256').update(token).digest('hex');
const dummy = '0'.repeat(32)+':'+ '0'.repeat(128);
const attempts = new Map<string,{count:number;until:number}>();
let concurrent = 0;
function limited(key:string) {
  const now=Date.now();
  for(const [k,v] of attempts) if(v.until<=now) attempts.delete(k);
  if(!attempts.has(key) && attempts.size>=5000) return true;
  const row=attempts.get(key) || {count:0,until:now+15*60000};
  row.count++;
  attempts.set(key,row);
  return row.count>10;
}
export function getSessionToken(header: string | undefined) {
  const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(header || '');
  return match?.[1] || null;
}
export async function getLocalSession(token:string) {
  const result=await pool.query(
    'SELECT user_id FROM local_sessions WHERE token_hash=$1 AND expires_at>now()', [digest(token)]
  );
  return result.rows[0]?.user_id as number | undefined;
}
export const localAuthRouter = Router();
localAuthRouter.post('/login',async(req,res)=>{
  res.set('Cache-Control','no-store');
  const email=typeof req.body?.email==='string'?req.body.email.trim().toLowerCase():'';
  const password=typeof req.body?.password==='string'?req.body.password:'';
  if(!email || email.length>254 || !password || password.length>128) return res.status(400).json({error:'بيانات الدخول غير صالحة.'});
  if(limited('ip:'+req.ip) || limited('account:'+email) || concurrent>=4) return res.status(429).json({error:'محاولات كثيرة، أعد المحاولة لاحقاً.'});
  concurrent++;
  try {
    const {rows}=await pool.query('SELECT u.id,u.active,u.approval_status,c.password_hash FROM users u JOIN local_credentials c ON c.user_id=u.id WHERE u.email=$1',[email]);
    const row=rows[0];
    const valid=await verifyPassword(password,row?.password_hash || dummy);
    if(!row || !valid || !row.active || row.approval_status!=='approved') return res.status(401).json({error:'بيانات الدخول غير صحيحة أو الحساب غير معتمد.'});
    const token=randomBytes(32).toString('base64url');
    await pool.query('DELETE FROM local_sessions WHERE expires_at<=now()');
    await pool.query("INSERT INTO local_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '8 hours')",[digest(token),row.id]);
    return res.json({token});
  } catch { return res.status(503).json({error:'خدمة الدخول المحلي غير متاحة.'}); }
  finally {concurrent--;}
});
localAuthRouter.post('/logout',async(req,res)=>{
  res.set('Cache-Control','no-store');
  const token=getSessionToken(req.headers.authorization);
  try {
    if(token) await pool.query('DELETE FROM local_sessions WHERE token_hash=$1',[digest(token)]);
    return res.json({ok:true});
  } catch {return res.status(503).json({error:'تعذر إنهاء الجلسة على الخادم.'});}
});
