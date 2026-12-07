'use strict';
const {validDate}=require('./v32-flow');
const schema=`
CREATE TABLE IF NOT EXISTS v33_drafts (
 user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,site_id INT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 kind TEXT NOT NULL CHECK(kind IN ('risk','tbm','action')),company_id INT REFERENCES contractors(id),
 fields JSONB NOT NULL,version INT NOT NULL DEFAULT 1,updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,site_id,kind)
);
CREATE TABLE IF NOT EXISTS v33_permits (
 id BIGSERIAL PRIMARY KEY,site_id INT NOT NULL REFERENCES sites(id),contractor_id INT REFERENCES contractors(id),
 kind TEXT NOT NULL,work TEXT NOT NULL,area TEXT NOT NULL,work_date DATE NOT NULL,from_time TIME NOT NULL,to_time TIME NOT NULL,
 controls TEXT NOT NULL,emergency TEXT NOT NULL,requested_by INT NOT NULL REFERENCES users(id),
 status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK(status IN ('SUBMITTED','APPROVED','REJECTED','CANCELLED','CLOSED')),
 submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),decided_by INT REFERENCES users(id),decided_at TIMESTAMPTZ,
 decision_note TEXT,closed_by INT REFERENCES users(id),closed_at TIMESTAMPTZ,close_note TEXT,
 CHECK(from_time<to_time)
);
CREATE TABLE IF NOT EXISTS v33_permit_events (
 id BIGSERIAL PRIMARY KEY,permit_id BIGINT NOT NULL REFERENCES v33_permits(id),
 actor_id INT NOT NULL REFERENCES users(id),event TEXT NOT NULL,note TEXT NOT NULL DEFAULT '',created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS v33_permits_scope ON v33_permits(site_id,contractor_id,work_date,status);
CREATE INDEX IF NOT EXISTS v33_risk_date ON risks(site_id,risk_date,contractor_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS v33_tbm_date ON tbms(site_id,tbm_date,contractor_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS v33_action_status ON actions(site_id,contractor_id,status) WHERE deleted_at IS NULL;
`;
const roles=['ADMIN','MANAGER','SAFETY_MANAGER','SITE_DIRECTOR'];
const permitKinds=['화기 작업','고소 작업','밀폐공간 작업','양중 작업','굴착 작업','전기 작업','기타 위험작업'];
const fields={risk:['rd','riskPeriodStart','riskPeriodEnd','riskContractor','riskCategory','ra','rw','rh','rf','rs','rm'],tbm:['td','tbmContractor','tt','tw','tp','th','tm'],action:['actionContractor','issueText','ai','am','ad']};
const n=v=>Number.isSafeInteger(Number(v))&&Number(v)>0;
const err=(msg,status=400)=>Object.assign(new Error(msg),{status});
const str=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max?v.trim():null;
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function period(from,to){if(!validDate(from)||!validDate(to)||from>to||(Date.parse(to)-Date.parse(from))/864e5>365)throw err('조회 기간은 최대 366일이며 시작일과 종료일을 확인하세요.');return [from,to];}
function validatePermit(b,now=day()){
 const kind=permitKinds.includes(b.kind)?b.kind:null,work=str(b.work,300),area=str(b.area,300),controls=str(b.controls,4000),emergency=str(b.emergency,2000);
 const time=x=>typeof x==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x);
 if(!kind||!work||!area||!controls||!emergency||!validDate(b.work_date)||b.work_date<now||!time(b.from_time)||!time(b.to_time)||b.from_time>=b.to_time)throw err('작업종류, 작업일(오늘 이후), 작업시간, 장소, 안전조치와 비상대응을 모두 확인하세요. 야간 연속작업은 날짜별 신청이 필요합니다.');
 return {kind,work,area,controls,emergency,work_date:b.work_date,from_time:b.from_time,to_time:b.to_time};
}
function draftFields(kind,obj){if(!fields[kind]||!obj||typeof obj!=='object'||Array.isArray(obj))throw err('임시저장 대상이 올바르지 않습니다.');
 const out={};for(const k of fields[kind]){if(obj[k]===undefined)continue;if(typeof obj[k]!=='string'||obj[k].length>8000)throw err('임시저장 입력이 너무 길거나 형식이 올바르지 않습니다.');out[k]=obj[k];}return out;}
function register({app,auth,q,one,pool,user,companyScope,siteRole}){
 const fail=(res,e)=>{if(e.status)return res.status(e.status).json({error:e.message});console.error('v33 operations',e);return res.status(500).json({error:'통합 운영 기능 처리 중 오류가 발생했습니다.'});};
 const route=(method,path,fn)=>app[method]('/api/v33'+path,auth,async(req,res)=>{try{await fn(req,res)}catch(e){fail(res,e)}});
 app.use('/api/v33',(req,res,next)=>{res.set('Cache-Control','private, no-store');next()});
 async function scope(req,id,allowAll=false){
  const u=await user(req);if(!u?.active)throw err('로그인이 필요합니다.',401);
  if(id==='all'&&allowAll){if(u.role!=='ADMIN')throw err('전체 현장 조회 권한이 없습니다.',403);return {site:null,cid:null,restricted:false,role:'ADMIN',uid:u.id};}
  if(!n(id))throw err('개별 현장을 선택하세요.');
  const s=await companyScope(req,Number(id));if(!s.allowed||s.restricted&&!s.contractor_id)throw err('현장 또는 업체 권한이 없습니다.',403);
  if(!await one('SELECT id FROM sites WHERE id=$1',[Number(id)]))throw err('현장을 찾을 수 없습니다.',404);
  return {site:Number(id),cid:s.restricted?Number(s.contractor_id):null,restricted:s.restricted,role:await siteRole(req,Number(id)),uid:u.id};
 }
 async function company(s,c){
  if(c==='PRIME'||c===''||c==null){if(s.restricted)throw err('소속 업체를 선택하세요.',403);return null;}
  if(!n(c)||s.restricted&&Number(c)!==s.cid)throw err('업체 권한이 없습니다.',403);
  if(!await one('SELECT id FROM contractors WHERE site_id=$1 AND id=$2 AND active=true',[s.site,Number(c)]))throw err('활성 협력업체를 선택하세요.');
  return Number(c);
 }
 const filter=(a='$1',b='$2',t='')=>`(${a}::int IS NULL OR ${t}site_id=${a}) AND (${b}::int IS NULL OR ${t}contractor_id=${b})`;
 async function statistics(s,from,to){
  const p=[s.site,s.cid,from,to];
  const [trend,categories,levels,sites,submissions,permits,weekly,repeated,high_risk]=await Promise.all([
   q(`WITH days AS (SELECT generate_series(date_trunc('week',$3::date)::timestamp,date_trunc('week',$4::date)::timestamp,interval '7 days')::date week),
   r AS (SELECT date_trunc('week',risk_date)::date week,count(*)::int n FROM risks WHERE deleted_at IS NULL AND ${filter()} AND risk_date BETWEEN $3 AND $4 GROUP BY 1),
   t AS (SELECT date_trunc('week',tbm_date)::date week,count(*)::int n FROM tbms WHERE deleted_at IS NULL AND ${filter()} AND tbm_date BETWEEN $3 AND $4 GROUP BY 1)
   SELECT to_char(d.week,'YYYY-MM-DD') week,coalesce(r.n,0) risks,coalesce(t.n,0) tbms FROM days d LEFT JOIN r USING(week) LEFT JOIN t USING(week) ORDER BY d.week`,p),
   q(`SELECT coalesce(nullif(category,''),'미분류') label,count(*)::int count FROM risks WHERE deleted_at IS NULL AND ${filter()} AND risk_date BETWEEN $3 AND $4 GROUP BY 1 ORDER BY count DESC,label`,p),
   q(`SELECT coalesce(nullif(level,''),'미분류') label,count(*)::int count FROM risks WHERE deleted_at IS NULL AND ${filter()} AND risk_date BETWEEN $3 AND $4 GROUP BY 1 ORDER BY count DESC,label`,p),
   q(`WITH g AS (
     SELECT id site_id,NULL::int contractor_id,name,true whole FROM sites WHERE $1::int IS NULL
     UNION ALL SELECT site_id,id,name,false FROM contractors WHERE site_id=$1 AND ($2::int IS NULL OR id=$2)
     UNION ALL SELECT id,NULL::int,'원청·미지정',false FROM sites WHERE id=$1 AND $2::int IS NULL
   ), a AS (SELECT * FROM actions WHERE deleted_at IS NULL AND ${filter()})
   SELECT g.site_id,g.contractor_id,g.name,count(a.id)::int total,
   count(a.id) FILTER(WHERE a.status='DONE' AND a.verified_at IS NOT NULL)::int confirmed,
   count(a.id) FILTER(WHERE a.status='DONE' AND a.verified_at IS NULL)::int awaiting,
   count(a.id) FILTER(WHERE a.status IS DISTINCT FROM 'DONE')::int open,
   count(a.id) FILTER(WHERE a.status IS DISTINCT FROM 'DONE' AND a.due_date<(now() AT TIME ZONE 'Asia/Seoul')::date)::int overdue
   FROM g LEFT JOIN a ON a.site_id=g.site_id AND (g.whole OR a.contractor_id IS NOT DISTINCT FROM g.contractor_id) GROUP BY g.site_id,g.contractor_id,g.name ORDER BY overdue DESC,g.name`,p.slice(0,2)),
   q(`SELECT c.site_id,c.id contractor_id,c.name,s.name site_name,coalesce(w.status,'NONE') status
     FROM contractors c JOIN sites s ON s.id=c.site_id LEFT JOIN weekly_contractor_submissions w ON w.site_id=c.site_id AND w.contractor_id=c.id AND w.week_start=date_trunc('week',$3::date)::date
     WHERE c.active=true AND ($1::int IS NULL OR c.site_id=$1) AND ($2::int IS NULL OR c.id=$2) ORDER BY s.name,c.name`,[s.site,s.cid,to]),
   q(`SELECT status,count(*)::int count FROM v33_permits WHERE ${filter()} AND work_date BETWEEN $3 AND $4 GROUP BY status`,p),
   q(`SELECT w.status,count(*)::int count FROM weekly_risk_reviews w WHERE ($1::int IS NULL OR w.site_id=$1) AND w.archived_at IS NULL AND w.week_start<=$4::date AND w.week_start+6>=$3::date AND ($2::int IS NULL OR EXISTS(SELECT 1 FROM jsonb_array_elements(COALESCE(w.snapshot,'[]'::jsonb)) r WHERE r->>'contractor_id'=$2::text)) GROUP BY w.status`,p),
   q(`SELECT trim(hazard) label,count(*)::int count FROM risks WHERE deleted_at IS NULL AND ${filter()} AND risk_date BETWEEN $3 AND $4 AND nullif(trim(hazard),'') IS NOT NULL GROUP BY 1 HAVING count(*)>1 ORDER BY count DESC,label LIMIT 10`,p),
   q(`SELECT r.id,r.site_id,s.name site_name,c.name contractor_name,r.risk_date::text risk_date,r.work,r.hazard,r.measure,r.score FROM risks r JOIN sites s ON s.id=r.site_id LEFT JOIN contractors c ON c.id=r.contractor_id WHERE r.deleted_at IS NULL AND ${filter('$1','$2','r.')} AND r.risk_date BETWEEN $3 AND $4 AND r.level='높음' ORDER BY r.score DESC,r.risk_date DESC,r.id LIMIT 101`,p)
  ]);
  return {from,to,trend,categories,levels,groups:sites,submissions,permits,weekly,repeated,high_risk:high_risk.slice(0,100),high_risk_truncated:high_risk.length>100,generated_at:new Date().toISOString()};
 }
 route('get','/statistics',async(req,res)=>{const s=await scope(req,req.query.site_id,true),[from,to]=period(req.query.from,req.query.to);res.json(await statistics(s,from,to));});
 route('get','/alerts',async(req,res)=>{
  const s=await scope(req,req.query.site_id,true),p=[s.site,s.cid];
  const tasks=await q(`SELECT 'action' kind,a.id::text id,a.site_id,s.name site_name,coalesce(a.issue_text,a.item,'지적사항') title,'OVERDUE' state,a.due_date::text date FROM actions a JOIN sites s ON s.id=a.site_id WHERE a.deleted_at IS NULL AND ${filter('$1','$2','a.')} AND a.status IS DISTINCT FROM 'DONE' AND a.due_date<(now() AT TIME ZONE 'Asia/Seoul')::date
   UNION ALL SELECT 'action',a.id::text,a.site_id,s.name,coalesce(a.issue_text,a.item,'조치사항'),'VERIFY',NULL FROM actions a JOIN sites s ON s.id=a.site_id WHERE a.deleted_at IS NULL AND ${filter('$1','$2','a.')} AND a.status='DONE' AND a.verified_at IS NULL
   UNION ALL SELECT 'permit',a.id::text,a.site_id,s.name,a.work,CASE WHEN a.status='SUBMITTED' THEN 'PERMIT_PENDING' ELSE 'PERMIT_EXPIRED' END,a.work_date::text FROM v33_permits a JOIN sites s ON s.id=a.site_id WHERE ${filter('$1','$2','a.')} AND (a.status='SUBMITTED' OR (a.status='APPROVED' AND (a.work_date+a.to_time)<(now() AT TIME ZONE 'Asia/Seoul')))
   UNION ALL SELECT 'tbm',t.id::text,t.site_id,s.name,coalesce(t.work_name,'TBM'),'TBM_PENDING',t.tbm_date::text FROM tbms t JOIN record_approvals a ON a.record_type='tbm' AND a.record_id=t.id AND a.site_id=t.site_id JOIN sites s ON s.id=t.site_id WHERE t.deleted_at IS NULL AND ${filter('$1','$2','t.')} AND a.status='SUBMITTED'
   UNION ALL SELECT 'weekly',w.id::text,w.site_id,s.name,'주간 위험성평가','WEEKLY_PENDING',w.week_start::text FROM weekly_risk_reviews w JOIN sites s ON s.id=w.site_id WHERE ($1::int IS NULL OR w.site_id=$1) AND w.status='PENDING' AND w.archived_at IS NULL AND ($2::int IS NULL OR EXISTS(SELECT 1 FROM jsonb_array_elements(COALESCE(w.snapshot,'[]'::jsonb)) r WHERE r->>'contractor_id'=$2::text))
   UNION ALL SELECT 'company',ws.contractor_id::text,ws.site_id,s.name,c.name||' · 주간 위험성평가',CASE WHEN ws.status='SUBMITTED' THEN 'COMPANY_PENDING' ELSE 'COMPANY_READY' END,ws.week_start::text FROM weekly_contractor_submissions ws JOIN contractors c ON c.id=ws.contractor_id AND c.active=true JOIN sites s ON s.id=ws.site_id WHERE ${filter('$1','$2','ws.')} AND ws.status IN ('SUBMITTED','APPROVED') AND NOT EXISTS(SELECT 1 FROM weekly_risk_reviews w WHERE w.site_id=ws.site_id AND w.week_start=ws.week_start AND w.status IN ('PENDING','APPROVED') AND w.archived_at IS NULL)
   ORDER BY state,date NULLS LAST,id LIMIT 101`,p);
  res.json({items:tasks.slice(0,100),truncated:tasks.length>100,checked_at:new Date().toISOString()});
 });
 function canDraft(s,k){if(!fields[k])throw err('임시저장 유형 오류');if(k==='action'&&!['ADMIN','MANAGER'].includes(s.role))throw err('지적 등록 권한이 없습니다.',403);}
 route('get','/draft/:kind',async(req,res)=>{const s=await scope(req,req.query.site_id),k=req.params.kind;canDraft(s,k);const row=await one('SELECT fields,version,updated_at,company_id FROM v33_drafts WHERE user_id=$1 AND site_id=$2 AND kind=$3 AND ($4::int IS NULL OR company_id=$4)',[s.uid,s.site,k,s.cid]);res.json({draft:row||null});});
 route('put','/draft/:kind',async(req,res)=>{
  const b=req.body,s=await scope(req,b.site_id),k=req.params.kind;canDraft(s,k);
  const f=draftFields(k,b.fields);if(k!=='action'&&!f[fields[k].find(x=>x.endsWith('Contractor'))])throw err('업체 또는 원청 자체 작성을 선택하세요.');const cid=await company(s,f[fields[k].find(x=>x.endsWith('Contractor'))]);
  const v=Number(b.version);if(!Number.isInteger(v)||v<0)throw err('임시저장 버전을 확인하세요.');
  const row=await one(`INSERT INTO v33_drafts(user_id,site_id,kind,company_id,fields,version) SELECT $1,$2,$3,$4,$5::jsonb,1 WHERE $6::int=0
   ON CONFLICT(user_id,site_id,kind) DO NOTHING RETURNING version,updated_at`,[s.uid,s.site,k,cid,JSON.stringify(f),v]);
  if(row)return res.json(row);
  if(!v)throw err('다른 임시저장 자료가 있습니다. 다시 불러오세요.',409);
  const updated=await one('UPDATE v33_drafts SET fields=$5::jsonb,company_id=$4,version=version+1,updated_at=now() WHERE user_id=$1 AND site_id=$2 AND kind=$3 AND version=$6 AND ($7::int IS NULL OR company_id=$7) RETURNING version,updated_at',[s.uid,s.site,k,cid,JSON.stringify(f),v,s.cid]);
  if(!updated)throw err('다른 화면에서 임시저장 내용이 변경되었습니다. 다시 불러오세요.',409);res.json(updated);
 });
 route('delete','/draft/:kind',async(req,res)=>{const b=req.body,s=await scope(req,b.site_id),k=req.params.kind;canDraft(s,k);if(!n(b.version))throw err('임시저장 버전을 확인하세요.');const d=await one('DELETE FROM v33_drafts WHERE user_id=$1 AND site_id=$2 AND kind=$3 AND version=$4 AND ($5::int IS NULL OR company_id=$5) RETURNING version',[s.uid,s.site,k,b.version,s.cid]);res.json({deleted:!!d});});
 route('get','/permit-options',async(req,res)=>{const s=await scope(req,req.query.site_id);res.json({companies:await q('SELECT id,name FROM contractors WHERE site_id=$1 AND active=true AND ($2::int IS NULL OR id=$2) ORDER BY name',[s.site,s.cid]),restricted:s.restricted,company_id:s.cid,can_decide:roles.includes(s.role),kinds:permitKinds});});
 route('get','/permits',async(req,res)=>{const s=await scope(req,req.query.site_id,true),[from,to]=period(req.query.from,req.query.to);const list=await q(`SELECT p.*,s.name site_name,c.name contractor_name,u.name requester,d.name decider FROM v33_permits p JOIN sites s ON s.id=p.site_id LEFT JOIN contractors c ON c.id=p.contractor_id LEFT JOIN users u ON u.id=p.requested_by LEFT JOIN users d ON d.id=p.decided_by WHERE ${filter('$1','$2','p.')} AND p.work_date BETWEEN $3 AND $4 ORDER BY p.work_date DESC,p.id DESC LIMIT 501`,[s.site,s.cid,from,to]);res.json({rows:list.slice(0,500),truncated:list.length>500,can_decide:roles.includes(s.role),uid:s.uid});});
 route('post','/permits',async(req,res)=>{const b=req.body,s=await scope(req,b.site_id),cid=await company(s,b.company_id),v=validatePermit(b);const db=await pool.connect();try{await db.query('BEGIN');const p=(await db.query(`INSERT INTO v33_permits(site_id,contractor_id,kind,work,area,work_date,from_time,to_time,controls,emergency,requested_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,[s.site,cid,v.kind,v.work,v.area,v.work_date,v.from_time,v.to_time,v.controls,v.emergency,s.uid])).rows[0];await db.query("INSERT INTO v33_permit_events(permit_id,actor_id,event) VALUES($1,$2,'SUBMITTED')",[p.id,s.uid]);await db.query('COMMIT');res.status(201).json(p);}catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}});
 async function permit(req,id){if(!n(id))throw err('작업허가 번호 오류');const p=await one('SELECT * FROM v33_permits WHERE id=$1',[id]);if(!p)throw err('작업허가서를 찾을 수 없습니다.',404);const s=await scope(req,p.site_id);if(s.restricted&&Number(p.contractor_id)!==s.cid)throw err('해당 업체의 작업허가서를 조회할 수 없습니다.',403);return {p,s};}
 route('get','/permits/:id/events',async(req,res)=>{const {p}=await permit(req,req.params.id);res.json(await q('SELECT e.event,e.note,e.created_at,u.name actor FROM v33_permit_events e LEFT JOIN users u ON u.id=e.actor_id WHERE e.permit_id=$1 ORDER BY e.id',[p.id]));});
 route('post','/permits/:id/transition',async(req,res)=>{
  const {p,s}=await permit(req,req.params.id),state=req.body.state,note=str(req.body.note,2000);if(!note)throw err('결재 또는 종료·취소 사유를 입력하세요.');
  const manager=roles.includes(s.role),owner=Number(p.requested_by)===Number(s.uid);
  if(!['APPROVED','REJECTED','CANCELLED','CLOSED'].includes(state))throw err('잘못된 상태 변경입니다.');
  if(['APPROVED','REJECTED'].includes(state)&&(!manager||owner))throw err('본인 상신건은 승인·반려할 수 없습니다. 다른 원청 결재자가 필요합니다.',403);
  if(state==='CANCELLED'&&!manager&&!owner||state==='CLOSED'&&!manager&&!owner)throw err('작업허가서 변경 권한이 없습니다.',403);
  const db=await pool.connect();try{await db.query('BEGIN');
   const fresh=(await db.query('SELECT *, (work_date+to_time)>(now() AT TIME ZONE \'Asia/Seoul\') AS not_expired FROM v33_permits WHERE id=$1 FOR UPDATE',[p.id])).rows[0];
   if((['APPROVED','REJECTED'].includes(state)&&fresh.status!=='SUBMITTED')||(state==='APPROVED'&&!fresh.not_expired)||(state==='CLOSED'&&fresh.status!=='APPROVED')||(state==='CANCELLED'&&!['SUBMITTED','APPROVED'].includes(fresh.status)))throw err('이미 처리되었거나 허가 시간이 종료되었습니다.',409);
   const decision=['APPROVED','REJECTED'].includes(state);
   const row=(await db.query(decision?'UPDATE v33_permits SET status=$2,decided_by=$3,decided_at=now(),decision_note=$4 WHERE id=$1 RETURNING *':'UPDATE v33_permits SET status=$2,closed_by=$3,closed_at=now(),close_note=$4 WHERE id=$1 RETURNING *',[p.id,state,s.uid,note])).rows[0];
   await db.query('INSERT INTO v33_permit_events(permit_id,actor_id,event,note) VALUES($1,$2,$3,$4)',[p.id,s.uid,state,note]);await db.query('COMMIT');res.json(row);
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 });
 // Print-ready report uses exactly the same aggregates and permission scope as statistics.
 route('get','/report',async(req,res)=>{
  const s=await scope(req,req.query.site_id,true),[from,to]=period(req.query.from,req.query.to),data=await statistics(s,from,to);
  const details=await q(`SELECT a.id,a.site_id,s.name site_name,c.name contractor_name,coalesce(a.issue_text,a.item,'') issue,a.item,a.manager,a.due_date::text due_date,a.status,a.verified_at FROM actions a JOIN sites s ON s.id=a.site_id LEFT JOIN contractors c ON c.id=a.contractor_id WHERE a.deleted_at IS NULL AND ${filter('$1','$2','a.')} AND (a.status IS DISTINCT FROM 'DONE' OR a.verified_at IS NULL) ORDER BY a.due_date NULLS LAST,a.id LIMIT 501`,[s.site,s.cid]);
  res.json({...data,details:details.slice(0,500),details_truncated:details.length>500});
 });
}
module.exports={schema,register,validatePermit,draftFields,period,permitKinds};
