'use strict';
const schema=`
ALTER TABLE tbms ADD COLUMN IF NOT EXISTS approved_source JSONB;
ALTER TABLE actions ADD COLUMN IF NOT EXISTS source_tbm_id INT REFERENCES tbms(id) ON DELETE SET NULL;
CREATE TABLE IF NOT EXISTS v32_tbm_checks(
 id SERIAL PRIMARY KEY,tbm_id INT NOT NULL REFERENCES tbms(id),
 note TEXT NOT NULL,checked_by INT REFERENCES users(id),checked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS v32_checks_tbm_idx ON v32_tbm_checks(tbm_id);
CREATE INDEX IF NOT EXISTS v32_actions_tbm_idx ON actions(source_tbm_id);
`;
const date=v=>v instanceof Date?v.toISOString().slice(0,10):String(v||'').slice(0,10);
const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&date(new Date(v))===v;
const positive=v=>Number.isSafeInteger(Number(v))&&Number(v)>0;
const same=(r,c)=>c==null?r.contractor_id==null&&r.entry_mode==='PRIME':Number(r.contractor_id)===Number(c);
function eligible(r,c,d){return same(r,c)&&date(r.period_start||r.risk_date)!==''&&date(r.period_start||r.risk_date)<=d&&date(r.period_end||r.period_start||r.risk_date)>=d;}
const approvedSql=`SELECT w.id AS weekly_id,w.week_start,w.revision,wr.approved_at,wr.snapshot
 FROM weekly_risk_reviews w JOIN weekly_risk_revisions wr ON wr.weekly_id=w.id AND wr.revision=w.revision
 WHERE w.site_id=$1 AND w.week_start<=$2::date AND w.week_start+7>$2::date AND w.status='APPROVED'
 AND wr.approved_at IS NOT NULL AND wr.cancelled_at IS NULL`;
const rowsOf=(doc,c,d)=>(Array.isArray(doc.snapshot)?doc.snapshot:[]).filter(r=>eligible(r,c,d));
const identity=doc=>({weekly_id:doc.weekly_id,revision:doc.revision,week_start:date(doc.week_start),approved_at:doc.approved_at});
function error(message,status=400){return Object.assign(new Error(message),{status});}
async function resolve(db,sid,c,d,source){
 if(!source)return null;
 if(!validDate(d)||!positive(source.weekly_id)||!positive(source.revision)||!Array.isArray(source.risk_ids)||!source.risk_ids.length||source.risk_ids.length>100||!source.risk_ids.every(positive)||new Set(source.risk_ids.map(Number)).size!==source.risk_ids.length)throw error('연결할 승인 평가 항목을 다시 선택하세요.');
 const doc=(await db.query(approvedSql+' AND w.id=$3 AND w.revision=$4 FOR SHARE OF w,wr',[sid,d,source.weekly_id,source.revision])).rows[0];
 if(!doc)throw error('평가의 승인이 취소되었거나 개정되었습니다. 최신 승인 평가를 다시 확인하세요.',409);
 const items=rowsOf(doc,c,d).filter(r=>source.risk_ids.map(Number).includes(Number(r.id)));
 if(items.length!==source.risk_ids.length)throw error('해당 업체 및 작업일에 적용되는 승인 항목만 연결할 수 있습니다.',409);
 return {...identity(doc),linked_date:d,items};
}
function register({app,auth,q,one,pool,user,companyScope}){
 const fail=(res,e)=>{if(e.status)return res.status(e.status).json({error:e.message});console.error('v32 flow',e);return res.status(500).json({error:'통합 업무 조회 중 오류가 발생했습니다.'});};
 app.use('/api/v32',(req,res,next)=>{res.set('Cache-Control','private, no-store');next()});
 app.get('/api/v32/approved',auth,async(req,res)=>{try{
  const sid=Number(req.query.site_id),d=req.query.date,c=req.query.company==='PRIME'?null:Number(req.query.company);
  if(!validDate(d)||!positive(sid)||(c!==null&&!positive(c)))throw error('현장, 업체와 실시일을 선택하세요.');
  const scope=await companyScope(req,sid);
  if(!scope.allowed||scope.restricted&&(!scope.contractor_id||c!==Number(scope.contractor_id)))throw error('해당 업체 조회 권한이 없습니다.',403);
  if(c!==null&&!await one('SELECT id FROM contractors WHERE id=$1 AND site_id=$2 AND active=true',[c,sid]))throw error('해당 현장의 업체가 아닙니다.');
  const docs=await q(approvedSql,[sid,d]);
  res.json(docs.map(doc=>({...identity(doc),items:rowsOf(doc,c,d)})).filter(x=>x.items.length));
 }catch(e){fail(res,e)}});
 async function tbm(req,id){
  if(!positive(id))throw error('TBM 번호가 올바르지 않습니다.');
  const t=await one('SELECT * FROM tbms WHERE id=$1 AND deleted_at IS NULL',[id]);if(!t)throw error('TBM을 찾을 수 없습니다.',404);
  const scope=await companyScope(req,t.site_id);
  if(!scope.allowed||scope.restricted&&(!scope.contractor_id||Number(scope.contractor_id)!==Number(t.contractor_id)))throw error('TBM 조회 권한이 없습니다.',403);
  return {t,scope};
 }
 app.get('/api/v32/tbm/:id',auth,async(req,res)=>{try{
  const {t,scope}=await tbm(req,req.params.id);
  const checks=await q('SELECT c.id,c.note,c.checked_at,u.name checker FROM v32_tbm_checks c LEFT JOIN users u ON u.id=c.checked_by WHERE c.tbm_id=$1 ORDER BY c.id DESC',[t.id]);
  const actions=await q('SELECT id,issue_text,status,verified_at,due_date FROM actions WHERE source_tbm_id=$1 AND site_id=$2 AND deleted_at IS NULL AND contractor_id IS NOT DISTINCT FROM $3::int ORDER BY id DESC',[t.id,t.site_id,t.contractor_id]);
  const source=t.approved_source;let active=false;
  if(source&&Array.isArray(source.items)&&source.items.length&&source.items.every(r=>eligible(r,t.contractor_id,date(t.tbm_date))))active=!!await one(approvedSql+' AND w.id=$3 AND w.revision=$4',[t.site_id,date(t.tbm_date),source.weekly_id,source.revision]);
  res.json({source,active,checks,actions,can_check:!scope.restricted});
 }catch(e){fail(res,e)}});
 app.post('/api/v32/tbm/:id/check',auth,async(req,res)=>{try{
  const {t,scope}=await tbm(req,req.params.id);if(scope.restricted)throw error('원청 관리자만 점검 기록을 등록할 수 있습니다.',403);
  const note=String(req.body.note||'').trim();if(!note||note.length>2000)throw error('점검 결과를 1~2000자로 입력하세요.');
  res.json(await one('INSERT INTO v32_tbm_checks(tbm_id,note,checked_by) VALUES($1,$2,$3) RETURNING *',[t.id,note,req.session.userId]));
 }catch(e){fail(res,e)}});
 app.get('/api/v32/flow',auth,async(req,res)=>{try{
  const d=req.query.date;if(!validDate(d))throw error('조회일을 확인하세요.');
  const all=req.query.site_id==='all',sid=Number(req.query.site_id),u=await user(req);
  if(!u?.active)throw error('사용 권한이 없습니다.',403);
  let scope={restricted:false};if(all){if(u.role!=='ADMIN')throw error('최고관리자만 전체 현장을 조회할 수 있습니다.',403);}else{if(!positive(sid))throw error('현장을 선택하세요.');scope=await companyScope(req,sid);if(!scope.allowed||scope.restricted&&!scope.contractor_id)throw error('현장 또는 업체 권한이 없습니다.',403);}
  const result=await q(`WITH group_rows AS (
    SELECT s.id site_id,s.name,NULL::int contractor_id,true whole FROM sites s WHERE $2::int IS NULL
    UNION ALL SELECT c.site_id,c.name,c.id,false FROM contractors c WHERE c.site_id=$2 AND c.active AND ($3::int IS NULL OR c.id=$3)
    UNION ALL SELECT s.id,'원청 자체·업체 확인 필요',NULL::int,false FROM sites s WHERE s.id=$2 AND $3::int IS NULL
  ), t AS (SELECT t.* FROM tbms t WHERE t.deleted_at IS NULL AND t.tbm_date=$1::date),
  a AS (SELECT a.* FROM actions a WHERE a.deleted_at IS NULL)
  SELECT g.*, 
    (SELECT CASE WHEN w.status='APPROVED' AND wr.approved_at IS NOT NULL AND wr.cancelled_at IS NULL THEN 'APPROVED' WHEN w.status='APPROVED' THEN 'INVALID' WHEN w.status='PENDING' THEN 'PENDING' ELSE w.status END FROM weekly_risk_reviews w LEFT JOIN weekly_risk_revisions wr ON wr.weekly_id=w.id AND wr.revision=w.revision WHERE w.site_id=g.site_id AND w.week_start<=$1::date AND w.week_start+7>$1::date ORDER BY w.id DESC LIMIT 1) weekly_status,
    (SELECT count(*)::int FROM t WHERE t.site_id=g.site_id AND (g.whole OR t.contractor_id IS NOT DISTINCT FROM g.contractor_id)) tbm_count,
    (SELECT count(*)::int FROM t WHERE t.site_id=g.site_id AND (g.whole OR t.contractor_id IS NOT DISTINCT FROM g.contractor_id) AND t.approved_source IS NOT NULL) linked_count,
    (SELECT count(*)::int FROM t WHERE t.site_id=g.site_id AND (g.whole OR t.contractor_id IS NOT DISTINCT FROM g.contractor_id) AND (EXISTS(SELECT 1 FROM v32_tbm_checks c WHERE c.tbm_id=t.id) OR EXISTS(SELECT 1 FROM a WHERE a.source_tbm_id=t.id))) checked_count,
    (SELECT count(*)::int FROM a WHERE a.site_id=g.site_id AND (g.whole OR a.contractor_id IS NOT DISTINCT FROM g.contractor_id) AND a.status<>'DONE') open_count,
    (SELECT count(*)::int FROM a WHERE a.site_id=g.site_id AND (g.whole OR a.contractor_id IS NOT DISTINCT FROM g.contractor_id) AND a.status<>'DONE' AND a.due_date<(now() AT TIME ZONE 'Asia/Seoul')::date) overdue_count,
    (SELECT count(*)::int FROM a WHERE a.site_id=g.site_id AND (g.whole OR a.contractor_id IS NOT DISTINCT FROM g.contractor_id) AND a.status='DONE' AND a.verified_at IS NULL) verify_count
   FROM group_rows g ORDER BY open_count DESC,g.name`,[d,all?null:sid,scope.restricted?scope.contractor_id:null]);
  res.json(result);
 }catch(e){fail(res,e)}});
}
module.exports={schema,register,resolve,eligible,validDate};
