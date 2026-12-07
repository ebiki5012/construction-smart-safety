// Optional integration test: uses PGlite, not a production database.
'use strict';
const assert=require('node:assert/strict');
const {PGlite}=require(process.env.PGLITE_PATH||'@electric-sql/pglite');
const {schema,required,scans,create}=require('../v34-system');
(async()=>{
 const db=new PGlite();
 const query=async(sql,args)=>typeof sql==='string'?db.query(sql,args):db.query(sql.text,sql.values);
 const pool={query,connect:async()=>({query,release(){}})};
 try{
  for(const [table,columns] of Object.entries(required)){
   if(table==='v34_system_errors')continue;
   const defs=columns.map(c=>c+' '+(c==='record_type'||c==='status'?'TEXT':c==='deleted_at'?'TIMESTAMPTZ':c==='approved_source'||c==='snapshot'?'JSONB':'INT'));
   await db.exec('CREATE TABLE '+table+'('+defs.join(',')+')');
  }
  await db.exec(schema);await db.exec(schema);
  await db.exec("INSERT INTO risks (id,site_id,frequency,severity,score) VALUES (1,1,2,3,6),(2,1,2,3,7); INSERT INTO tbms(id,site_id,risk_id) VALUES(3,2,1); INSERT INTO actions(id,site_id,risk_id,source_tbm_id) VALUES(4,1,99,3); INSERT INTO record_photos(record_type,record_id,site_id) VALUES('risk',999,1);");
  const s=create({pool,r2Ready:()=>false});
  try{
   const d=await s.runChecks();console.log(d.checks.map(x=>[x.name,x.state,x.count,x.code]));
   assert.equal(d.checks.length,scans.length+4);
   assert.equal(d.checks.find(x=>x.name==='DB 구조 및 버전 필수 항목').state,'ok');
   for(const name of ['평가 점수 불일치','TBM–위험성평가 연결','조치–위험성평가 연결','조치–TBM 연결','사진–원본 기록 연결'])assert.equal(d.checks.find(x=>x.name===name).count,1,name);
   assert.equal(d.checks.find(x=>x.name==='주간 평가–위험성평가 연결').state,'ok');
   s.onPoolError({code:'ECONNRESET'});await s.flush();
   const rows=(await db.query('SELECT * FROM v34_system_errors')).rows;assert.equal(rows.length,1);assert.equal(rows[0].code,'ECONNRESET');assert.equal((await s.getErrors()).rows.length,1);
   assert.equal((await db.query('SELECT score FROM risks ORDER BY id')).rows[1].score,7);
  }finally{s.close();}
  console.log('PASS V34 real PostgreSQL-compatible SQL: schema idempotence, 7 read-only checks, inconsistent fixture detection, sanitized persisted error.');
 }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
