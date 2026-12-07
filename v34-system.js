'use strict';
const crypto=require('node:crypto');
const {HeadBucketCommand}=require('@aws-sdk/client-s3');
const VERSION='35.0.0';
const schema=`
CREATE TABLE IF NOT EXISTS v34_system_errors(
 id BIGSERIAL PRIMARY KEY, request_id UUID NOT NULL UNIQUE, occurred_at TIMESTAMPTZ NOT NULL,
 method TEXT NOT NULL, route TEXT NOT NULL, status INT NOT NULL, code TEXT NOT NULL, duration_ms INT NOT NULL
);
CREATE INDEX IF NOT EXISTS v34_system_errors_time ON v34_system_errors(occurred_at DESC,id DESC);
`;
const required={
 users:['id','active','session_version'],sites:['id'],memberships:['user_id','site_id'],settings:['site_id'],
 contractors:['id','site_id'],contractor_memberships:['site_id','contractor_id','user_id'],
 risks:['id','site_id','contractor_id','frequency','severity','score','deleted_at'],
 tbms:['id','site_id','risk_id','approved_source','deleted_at'],actions:['id','site_id','risk_id','source_tbm_id','deleted_at'],
 record_photos:['id','record_type','record_id','site_id','deleted_at'],custom_records:['id','site_id'],custom_record_photos:['record_id'],
 weekly_risk_reviews:['id','site_id','snapshot','status'],weekly_risk_items:['weekly_id','risk_id'],
 record_approvals:['record_type','record_id','site_id'],v32_tbm_checks:['tbm_id'],v33_drafts:['version'],v33_permits:['status'],v33_permit_events:['permit_id'],v34_system_errors:['request_id']
};
const scans=[
 ['평가 점수 불일치',`SELECT id,site_id FROM risks WHERE deleted_at IS NULL AND frequency IS NOT NULL AND severity IS NOT NULL AND score IS DISTINCT FROM frequency*severity`],
 ['TBM–위험성평가 연결',`SELECT t.id,t.site_id FROM tbms t LEFT JOIN risks r ON r.id=t.risk_id WHERE t.deleted_at IS NULL AND t.risk_id IS NOT NULL AND (r.id IS NULL OR r.site_id IS DISTINCT FROM t.site_id)`],
 ['조치–위험성평가 연결',`SELECT a.id,a.site_id FROM actions a LEFT JOIN risks r ON r.id=a.risk_id WHERE a.deleted_at IS NULL AND a.risk_id IS NOT NULL AND (r.id IS NULL OR r.site_id IS DISTINCT FROM a.site_id)`],
 ['조치–TBM 연결',`SELECT a.id,a.site_id FROM actions a LEFT JOIN tbms t ON t.id=a.source_tbm_id WHERE a.deleted_at IS NULL AND a.source_tbm_id IS NOT NULL AND (t.id IS NULL OR t.site_id IS DISTINCT FROM a.site_id)`],
 ['주간 평가–위험성평가 연결',`SELECT w.id,w.site_id FROM weekly_risk_items i JOIN weekly_risk_reviews w ON w.id=i.weekly_id LEFT JOIN risks r ON r.id=i.risk_id WHERE r.id IS NULL OR r.site_id IS DISTINCT FROM w.site_id`],
 ['사진–원본 기록 연결',`SELECT p.id,p.site_id FROM record_photos p LEFT JOIN risks r ON p.record_type='risk' AND r.id=p.record_id AND r.site_id=p.site_id LEFT JOIN tbms t ON p.record_type='tbm' AND t.id=p.record_id AND t.site_id=p.site_id LEFT JOIN actions a ON p.record_type='action' AND a.id=p.record_id AND a.site_id=p.site_id WHERE p.deleted_at IS NULL AND r.id IS NULL AND t.id IS NULL AND a.id IS NULL`],
 ['업체–현장 배정 연결',`SELECT m.user_id AS id,m.site_id FROM contractor_memberships m LEFT JOIN contractors c ON c.id=m.contractor_id WHERE c.id IS NULL OR c.site_id IS DISTINCT FROM m.site_id`],
];
const errorCode=e=>{const c=String(e?.code||'');return /^(?:[0-9A-Z]{5}|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EPIPE|ENOTFOUND|EAI_AGAIN|LIMIT_[A-Z_]{1,30})$/.test(c)?c:'INTERNAL'};
const routeOf=req=>{const p=req.route?.path;return typeof p==='string'&&p.startsWith('/api/')&&/^[/a-zA-Z0-9_:.\-]+$/.test(p)&&p.length<=180?p:'API (라우팅 전 또는 미확인)';};
const safeLog=row=>console.error('[V34 system]',JSON.stringify(row));
function create({pool,r2Ready,r2,bucket}){
 const boot=Date.now(),pending=[],recent=[];let flushBusy=false,dropped=0,lastFlush=null,dbLogState='대기',checkBusy=null,lastCheck=null;
 const query=(sql,values=[])=>pool.query({text:sql,values,query_timeout:4500});
 function record(row){
  recent.unshift(row);if(recent.length>100)recent.pop();
  if(pending.length>=100){pending.shift();dropped++;}
  pending.push(row);safeLog(row);
 }
 async function flush(){
  if(flushBusy||!pending.length)return;
  flushBusy=true;const batch=pending.slice(0,25);
  try{
   await query(`INSERT INTO v34_system_errors(request_id,occurred_at,method,route,status,code,duration_ms)
    SELECT request_id,occurred_at,method,route,status,code,duration_ms FROM jsonb_to_recordset($1::jsonb)
    AS x(request_id uuid,occurred_at timestamptz,method text,route text,status int,code text,duration_ms int)
    ON CONFLICT(request_id) DO NOTHING`,[JSON.stringify(batch)]);
   for(const x of batch){const i=pending.findIndex(y=>y.request_id===x.request_id);if(i>=0)pending.splice(i,1);}
   lastFlush=new Date().toISOString();dbLogState='저장됨';
   // Only the new diagnostic log is bounded; no business tables are modified.
   await query('DELETE FROM v34_system_errors WHERE id IN (SELECT id FROM v34_system_errors ORDER BY id DESC OFFSET 1000 LIMIT 200)');
  }catch{dbLogState='저장 지연 · Render 로그 확인';}finally{flushBusy=false;}
 }
 const timer=setInterval(()=>void flush(),10000);timer.unref?.();
 function middleware(req,res,next){
  if(!req.path.startsWith('/api/'))return next();
  const start=Date.now(),id=crypto.randomUUID();res.setHeader('X-Request-ID',id);
  res.on('finish',()=>{if(res.statusCode>=500){record({request_id:id,occurred_at:new Date().toISOString(),method:req.method,route:routeOf(req),status:res.statusCode,code:res.locals.v34Code||'HTTP_'+res.statusCode,duration_ms:Math.min(2147483647,Date.now()-start)});}});
  next();
 }
 function onPoolError(e){record({request_id:crypto.randomUUID(),occurred_at:new Date().toISOString(),method:'SYSTEM',route:'PostgreSQL pool',status:500,code:errorCode(e),duration_ms:0});}
 function errorHandler(err,req,res,next){
  if(res.headersSent){if(req.path.startsWith('/api/'))record({request_id:res.getHeader('X-Request-ID')||crypto.randomUUID(),occurred_at:new Date().toISOString(),method:req.method,route:routeOf(req),status:500,code:errorCode(err),duration_ms:0});return res.destroy();}
  let status=Number(err.status||err.statusCode);if(!Number.isInteger(status)||status<400||status>599)status=500;
  if(String(err.code||'').startsWith('LIMIT_'))status=400;
  res.locals.v34Code=errorCode(err);
  const id=res.getHeader('X-Request-ID');
  return res.status(status).json({error:status>=500?'서버 처리 중 오류가 발생했습니다. 관리자에게 문의번호를 전달해주세요.':status===413?'요청 용량이 너무 큽니다.':status===400?'요청 내용을 확인해주세요.':'요청을 처리할 수 없습니다.',...(id?{request_id:id}:{})});
 }
 function result(name,state,ms,detail,extra={}){return {name,state,ms,detail,...extra};}
 async function storage(){
  const t=Date.now();if(!r2Ready())return result('R2 사진 저장소','warn',0,'연결 설정이 없습니다.');
  let client;try{client=r2();await client.send(new HeadBucketCommand({Bucket:bucket()}),{abortSignal:AbortSignal.timeout(5000)});return result('R2 사진 저장소','ok',Date.now()-t,'버킷 접근 확인 · 사진 업로드/다운로드까지 검증한 것은 아닙니다.');}
  catch(e){return result('R2 사진 저장소','warn',Date.now()-t,'버킷 접근 미확인 · 네트워크 또는 권한 확인 필요',{code:errorCode(e)});}finally{client?.destroy?.();}
 }
 async function database(){
  const checks=[];let t=Date.now(),client;
  try{client=await pool.connect();await client.query({text:'SELECT 1',query_timeout:4500});checks.push(result('PostgreSQL 연결','ok',Date.now()-t,'읽기 쿼리 성공'));
   // One transaction with a per-statement deadline, read-only even in production.
   await client.query({text:'BEGIN READ ONLY',query_timeout:4000});await client.query({text:"SET LOCAL statement_timeout = '3000ms'",query_timeout:4000});
   t=Date.now();const cols=(await client.query({text:'SELECT table_name,column_name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=ANY($1::text[])',values:[Object.keys(required)],query_timeout:4000})).rows;
   const found=new Set(cols.map(x=>x.table_name+'.'+x.column_name)),missing=Object.entries(required).flatMap(([table,cols])=>cols.filter(c=>!found.has(table+'.'+c)).map(c=>table+'.'+c));
   checks.push(result('DB 구조 및 버전 필수 항목',missing.length?'fail':'ok',Date.now()-t,missing.length?'필수 테이블 또는 컬럼 누락':'필수 컬럼 '+Object.values(required).flat().length+'개 존재 확인',{missing}));
   if(!missing.length){t=Date.now();for(const [name,sql] of scans){
    // Savepoints keep an individual check timeout from aborting the rest.
    await client.query({text:'SAVEPOINT v34_scan',query_timeout:4000});
    try{const rows=(await client.query({text:sql+' LIMIT 101',query_timeout:4000})).rows;checks.push(result(name,rows.length?'warn':'ok',Date.now()-t,rows.length?(rows.length>100?'100건 초과 의심 항목':rows.length+'건 의심 항목'):'불일치 없음',{count:Math.min(rows.length,100),truncated:rows.length>100,samples:rows.slice(0,5)}));await client.query({text:'RELEASE SAVEPOINT v34_scan',query_timeout:4000});}
    catch(e){await client.query({text:'ROLLBACK TO SAVEPOINT v34_scan',query_timeout:4000});await client.query({text:'RELEASE SAVEPOINT v34_scan',query_timeout:4000});checks.push(result(name,'warn',Date.now()-t,'검사 미완료',{code:errorCode(e)}));}
    t=Date.now();
   }}
   await client.query({text:'ROLLBACK',query_timeout:4000});
  }catch(e){if(!checks.length)checks.push(result('PostgreSQL 연결','fail',Date.now()-t,'연결 또는 읽기 실패',{code:errorCode(e)}));else checks.push(result('DB 점검','warn',Date.now()-t,'검사 미완료',{code:errorCode(e)}));if(client){try{await client.query({text:'ROLLBACK',query_timeout:2500});}catch{client.release(true);client=null;}}}
  finally{client?.release();}
  return checks;
 }
 async function runChecks(){
  if(checkBusy)return checkBusy;
  if(lastCheck&&Date.now()-Date.parse(lastCheck.checked_at)<30000)return lastCheck;
  checkBusy=(async()=>{const [db,store]=await Promise.all([database(),storage()]);
   lastCheck={version:VERSION,checked_at:new Date().toISOString(),checks:[result('웹 서버','ok',0,'현재 서버 응답 성공'),...db,store],uptime_seconds:Math.floor((Date.now()-boot)/1000),pool:{total:pool.totalCount,idle:pool.idleCount,waiting:pool.waitingCount}};return lastCheck;
  })();try{return await checkBusy;}finally{checkBusy=null;}
 }
 async function getErrors(){
  let rows=[],persisted=true;try{rows=(await query('SELECT request_id,occurred_at,method,route,status,code,duration_ms FROM v34_system_errors ORDER BY id DESC LIMIT 100')).rows;}catch{persisted=false;}
  const merged=[...new Map([...rows,...recent].map(r=>[r.request_id,r])).values()].sort((a,b)=>new Date(b.occurred_at)-new Date(a.occurred_at)).slice(0,100);
  return {rows:merged,persisted,pending:pending.length,dropped,last_flush:lastFlush,log_state:dbLogState,boot_at:new Date(boot).toISOString()};
 }
 function register({app,auth,user}){
  const admin=async(req,res,next)=>{try{const u=await user(req);if(!u?.active||u.role!=='ADMIN')return res.status(403).json({error:'최고관리자만 이용할 수 있습니다.'});next();}catch(e){next(e);}};
  app.get('/api/v34/system/status',auth,admin,async(req,res,next)=>{try{res.set('Cache-Control','private, no-store').json(await runChecks());}catch(e){next(e);}});
  app.get('/api/v34/system/errors',auth,admin,async(req,res,next)=>{try{res.set('Cache-Control','private, no-store').json(await getErrors());}catch(e){next(e);}});
 }
 return {middleware,errorHandler,onPoolError,register,flush,runChecks,getErrors,close:()=>clearInterval(timer)};
}
module.exports={create,schema,required,scans,errorCode,routeOf,VERSION};
