import assert from 'node:assert/strict';
import {createRequire} from 'node:module';const require=createRequire(import.meta.url);
const {resolve,eligible,validDate,register}=require('../v32-flow');
const day='2026-12-07',item={id:1,contractor_id:5,period_start:day,period_end:'2026-12-13',work:'철근',hazard:'추락',measure:'난간 확인'};
const other={...item,id:2,contractor_id:6},prime={...item,id:3,contractor_id:null,entry_mode:'PRIME'},unassigned={...item,id:4,contractor_id:null,entry_mode:'DIRECT'};
const doc={weekly_id:20,revision:2,week_start:day,approved_at:'2026-12-07T00:00:00Z',snapshot:[item,other,prime,unassigned]};
let current=doc;const db={query:async(sql,args)=>{assert.match(sql,/wr.cancelled_at IS NULL/);assert.match(sql,/FOR SHARE OF w,wr/);assert.deepEqual(args,[1,day,20,2]);return {rows:current?[current]:[]};}};
const pick={weekly_id:20,revision:2,risk_ids:[1]};
assert.equal(validDate('2026-02-30'),false);assert.equal(validDate(day),true);assert.equal(eligible(item,5,'2026-12-14'),false);assert.equal(eligible(prime,null,day),true);assert.equal(eligible(unassigned,null,day),false);
assert.deepEqual((await resolve(db,1,5,day,pick)).items,[item]);await assert.rejects(resolve(db,1,5,day,{...pick,risk_ids:[2]}),{status:409});await assert.rejects(resolve(db,1,5,day,{...pick,risk_ids:[1,1]}),{status:400});await assert.rejects(resolve(db,1,null,day,{...pick,risk_ids:[4]}),{status:409});current=null;await assert.rejects(resolve(db,1,5,day,pick),{status:409});assert.equal(await resolve(db,1,5,day,null),null);
const routes={};let scope={allowed:true,restricted:true,contractor_id:5},role='USER';const app={use(){},get(p,a,f){routes['GET '+p]=f},post(p,a,f){routes['POST '+p]=f}};
register({app,auth(){},user:async()=>({active:true,role}),companyScope:async()=>scope,one:async(sql)=>sql.startsWith('SELECT * FROM tbms')?{id:9,site_id:1,contractor_id:5,approved_source:null}:sql.startsWith('INSERT')?{id:10}: {id:5},q:async(sql)=>sql.startsWith('SELECT w.id')?[doc]:[]});
async function call(method,path,query={},body={}){let status=200,data;await routes[method+' '+path]({query,body,params:{id:'9'},session:{userId:8}},{status(n){status=n;return this},json(d){data=d;return this}});return {status,data};}
let r=await call('GET','/api/v32/approved',{site_id:1,date:day,company:'5'});assert.equal(r.status,200);assert.deepEqual(r.data[0].items,[item]);assert.equal((await call('GET','/api/v32/approved',{site_id:1,date:day,company:'6'})).status,403);
assert.equal((await call('GET','/api/v32/flow',{site_id:'all',date:day})).status,403);
assert.equal((await call('POST','/api/v32/tbm/:id/check',{}, {note:'확인'})).status,403);
scope={allowed:true,restricted:false};role='MANAGER';assert.equal((await call('POST','/api/v32/tbm/:id/check',{}, {note:'확인'})).status,200);assert.equal((await call('POST','/api/v32/tbm/:id/check',{}, {note:' '})).status,400);
console.log('PASS V32: approved revision filtering, same-company/period scope, cancelled revision rejection, duplicate rejection, HQ role and inspection permissions (mock queries)');
