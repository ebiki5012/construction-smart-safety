'use strict';
const assert=require('node:assert/strict');
const express=require('express');
const {create,required,scans,schema,errorCode,routeOf,VERSION}=require('../v34-system');
assert.equal(VERSION,require('../package.json').version);
assert.equal(errorCode({code:'23505',message:'SECRET'}),'23505');
assert.equal(errorCode({code:'password=SECRET'}),'INTERNAL');
assert.equal(routeOf({route:{path:'/api/test/:id'}}),'/api/test/:id');
assert.equal(routeOf({originalUrl:'/api/test/secret?token=secret'}),'API (라우팅 전 또는 미확인)');
const stored=[];const columns=Object.entries(required).flatMap(([table_name,a])=>a.map(column_name=>({table_name,column_name})));
let failDb=false,missing=false,failR2=false,fixtureWarning=false;
const query=async(sql,params)=>{const text=typeof sql==='string'?sql:sql.text;
 if(failDb)throw Object.assign(new Error('db secret'),{code:'ECONNRESET'});
 if(text.includes('information_schema.columns'))return {rows:missing?columns.slice(1):columns};
 if(text.startsWith('INSERT INTO v34_system_errors')){stored.push(...JSON.parse(sql.values[0]));return {rows:[]};}
 if(text.startsWith('SELECT request_id'))return {rows:[...stored]};
 if(scans.some(([,s])=>text.startsWith(s)))return {rows:fixtureWarning&&text.includes('frequency*severity')?[{id:1,site_id:2}]:[]};
 return {rows:[]};
};
const pool={query,connect:async()=>({query,release(){}}),totalCount:1,idleCount:0,waitingCount:0};
const options={pool,r2Ready:()=>true,r2:()=>({send:async()=>{if(failR2)throw Error('secret');},destroy(){}}),bucket:()=> 'private'};
(async()=>{
 const s=create(options),app=express();app.use(s.middleware);
 app.get('/api/test/:id',(req,res,next)=>next(Object.assign(new Error('private access token'),{code:'23505'})));
 app.get('/api/unavailable',(req,res)=>res.status(503).json({error:'미설정'}));
 const auth=(req,res,next)=>req.get('x-role')?next():res.status(401).json({error:'login'});
 s.register({app,auth,user:async req=>({role:req.get('x-role'),active:true})});app.use(s.errorHandler);
 const server=app.listen(0);await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;
 const get=(path,role)=>fetch(base+path,{headers:role?{'x-role':role}:{}});
 try{
  assert.equal((await get('/api/v34/system/status')).status,401);
  assert.equal((await get('/api/v34/system/errors','USER')).status,403);
  const r=await get('/api/test/secret?pass=PASSWORD'),data=await r.json();assert.equal(r.status,500);assert.equal(data.request_id,r.headers.get('x-request-id'));assert(!JSON.stringify(data).includes('private access token'));
  assert.equal((await get('/api/unavailable')).status,503);
  await s.flush();
  const errors=await (await get('/api/v34/system/errors','ADMIN')).json();assert.equal(errors.rows.length,2);assert.equal(errors.pending,0);assert.equal(errors.rows.find(x=>x.status===500).route,'/api/test/:id');assert(!JSON.stringify(errors).includes('PASSWORD'));assert(!JSON.stringify(errors).includes('private access token'));
  const d=await (await get('/api/v34/system/status','ADMIN')).json();assert.equal(d.version,VERSION);assert.equal(d.checks.length,scans.length+4);assert(d.checks.every(c=>c.state==='ok'));
 }finally{s.close();await new Promise(r=>server.close(r));}
 fixtureWarning=true;let tmp=create(options);let d=await tmp.runChecks();assert.equal(d.checks.find(x=>x.name==='평가 점수 불일치').state,'warn');tmp.close();
 missing=true;tmp=create(options);d=await tmp.runChecks();assert.equal(d.checks.find(x=>x.name==='DB 구조 및 버전 필수 항목').state,'fail');assert(!d.checks.some(x=>x.name==='평가 점수 불일치'));tmp.close();
 failDb=true;failR2=true;tmp=create(options);d=await tmp.runChecks();assert.equal(d.checks.find(x=>x.name==='PostgreSQL 연결').state,'fail');assert.equal(d.checks.find(x=>x.name==='R2 사진 저장소').state,'warn');assert.equal((await tmp.getErrors()).persisted,false);tmp.close();
 console.log('PASS V34 HTTP: authenticated admin, sanitized request ID, persistence, health success/fail/warn and schema guard');
})().catch(e=>{console.error(e);process.exitCode=1;});
