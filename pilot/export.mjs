import 'dotenv/config';
import ExcelJS from 'exceljs';
import pg from 'pg';
import { mkdir, rename, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';

const url = process.env.PILOT_DATABASE_URL;
if (!url) throw new Error('PILOT_DATABASE_URL is required');
const directory = resolve(process.env.PILOT_EXPORT_DIR || 'exports');
const minutes = Number(process.env.PILOT_EXPORT_MINUTES || 5);
if (!Number.isFinite(minutes) || minutes < 1) throw new Error('Invalid interval');
const pool = new pg.Pool({connectionString:url, max:1, connectionTimeoutMillis:10000});
const headings = ['المعرف الداخلي','الاتجاه','نوع الإحالة','التصنيف','الحالة','التخصص','تاريخ الإنشاء','تاريخ التحديث'];
async function snapshot() {
  const {rows} = await pool.query(`SELECT id, direction, outbound_type, classification, status, specialty, created_at, updated_at_text FROM referrals ORDER BY id`);
  const book = new ExcelJS.Workbook();
  const add = (name, records) => {
    const sheet = book.addWorksheet(name,{views:[{rightToLeft:true,state:'frozen',ySplit:1}]});
    sheet.addRow(headings);
    sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};
    sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF103D43'}};
    for (const col of sheet.columns) col.width=23;
    for (const r of records) sheet.addRow([String(r.id),r.direction==='out'?'صادر':'وارد',r.outbound_type||'',r.classification,r.status,r.specialty,r.created_at?.toISOString()||'',r.updated_at_text||'']);
    sheet.autoFilter={from:'A1',to:'H1'};
  };
  add('الكل',rows);
  add('الصادر',rows.filter(r=>r.direction==='out'));
  add('الوارد',rows.filter(r=>r.direction==='in'));
  await mkdir(directory,{recursive:true,mode:0o700});
  const tmp=join(directory,'.'+randomUUID()+'.xlsx');
  try {
    await book.xlsx.writeFile(tmp);
    await rename(tmp,join(directory,'WASL_2026.xlsx'));
  } finally { await rm(tmp,{force:true}); }
  console.log('WASL export complete: '+new Date().toISOString());
}
async function run(){
  try {await snapshot();} catch {console.error('WASL export failed; previous snapshot retained'); if(!process.argv.includes('--watch')) process.exitCode=1;}
}
try {
  await run();
  if(process.argv.includes('--watch')) {
    while(true){await new Promise(r=>setTimeout(r,minutes*60000));await run();}
  }
} finally {await pool.end();}
