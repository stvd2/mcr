import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { createPool } from '../src/db/index.ts';
import { hashPassword } from '../src/lib/local-password.ts';

const email=process.env.LOCAL_USER_EMAIL?.trim().toLowerCase();
const password=process.env.LOCAL_USER_PASSWORD;
const role=process.env.LOCAL_USER_ROLE;
const name=process.env.LOCAL_USER_NAME?.trim();
const department=process.env.LOCAL_USER_DEPARTMENT?.trim();
const allowed=['admin','medical_director','coordinator','doctor','beds','insurance','ambulance_manager'];
const pool=createPool();
async function main(){
  if(!email || !email.includes('@') || !password) throw new Error('Set LOCAL_USER_EMAIL and LOCAL_USER_PASSWORD');
  const hash=await hashPassword(password);
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    let result=await client.query('SELECT id FROM users WHERE email=$1 FOR UPDATE',[email]);
    if(!result.rows[0]){
      if(!role || !allowed.includes(role) || !name || !department) throw new Error('New account requires approved role, name and department');
      result=await client.query("INSERT INTO users(uid,full_name,username,email,role,department,requested_role,approval_status,active,last_active) VALUES($1,$2,$3,$4,$5,$6,$5,'approved',true,'local') RETURNING id",[randomUUID(),name,email.split('@')[0],email,role,department]);
    }
    const id=result.rows[0].id;
    await client.query('INSERT INTO local_credentials(user_id,password_hash) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET password_hash=excluded.password_hash',[id,hash]);
    await client.query('DELETE FROM local_sessions WHERE user_id=$1',[id]);
    await client.query('COMMIT');
    console.log('Local credentials configured; previous sessions revoked.');
  }catch(e){await client.query('ROLLBACK');throw e;}
  finally{client.release();}
}
main().catch(()=>{console.error('Local account setup failed; check configuration and migration.');process.exitCode=1;}).finally(()=>pool.end());
