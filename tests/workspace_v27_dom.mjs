// Full client scripts + mocked API, no real PostgreSQL records touched.
// Optional test: npm install --no-save jsdom; node tests/workspace_v27_dom.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {JSDOM,VirtualConsole}=require(process.env.JSDOM_PATH||'jsdom');
const root=new URL('../public/',import.meta.url);
const fixture=fs.readFileSync(new URL('browser_v25.py',import.meta.url),'utf8').split("js=r'''")[1].split("'''")[0];
const html=fs.readFileSync(new URL('index.html',root),'utf8').replace(/<link[^>]+>/g,'').replace(/<style>[\s\S]*?<\/style>/g,'').replace(/<script src="\/([^"?]+)[^" ]*"><\/script>/g,(_,name)=>'<script>'+fs.readFileSync(new URL(name,root),'utf8')+'</script>');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
for(const [role,width] of [['USER',390],['CONTRACTOR_MANAGER',390],['MANAGER',1280],['SAFETY_MANAGER',1280],['SITE_DIRECTOR',390]]){
 let markedWidth=width,mediaListeners=[];
 const errors=[],vc=new VirtualConsole();
 vc.on('jsdomError',e=>errors.push(e.message));vc.on('error',e=>errors.push(String(e)));
 const mock=fixture.replace('ROLE',JSON.stringify(role)).replace("else if(path==='/api/settings')", "else if(path==='/api/custom/forms')d=[{id:9,title:'점검일지',active:true,site_visible:true,parent_menu:'risk',fields:[]}];else if(path==='/api/settings')");
 const dom=new JSDOM(html.replace('<head>','<head>'+mock),{url:'http://localhost',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
  w.matchMedia=q=>({get matches(){return markedWidth<=900},media:q,addEventListener:(type,fn)=>mediaListeners.push(fn),removeEventListener(){},addListener(fn){mediaListeners.push(fn);},removeListener(){}});
  Object.defineProperty(w,'innerWidth',{get:()=>markedWidth});w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};w.open=()=>{};
 }});
 const w=dom.window,d=w.document,el=id=>d.getElementById(id),q=s=>d.querySelector(s),click=s=>{assert(q(s),s);q(s).click()},isActive=id=>!el(id).classList.contains('hidden');
 try{
 await pause(500);
 assert(isActive('dashboard'));assert(!el('app').classList.contains('hidden'));assert.equal(el('releaseVersion').textContent,'V32 · 통합 안전업무',errors.join(' ; '));
 assert(q('.v28-brand-wrap #brandTitle img[src="/brand/sm-logo.png"]'));assert(q('#login .sm-login-logo'));assert(q('.v28-account #who'));assert(q('.v28-site-select #site'));assert(q('#v24Dashboard .v28-metric'));assert(q('.sm30-section'));assert.equal(d.querySelectorAll('#v7_risk_write .sm30-section').length,4);assert.equal(d.querySelectorAll('#v7_tbm_write .sm30-section').length,3);assert(q('#v8ActionForm .sm30-entry-grid'));assert(q('#history .sm30-filter-card'));
 assert.equal(d.querySelectorAll('.nav button[data-p="weekly"]').length,1);assert.equal(el('dynamicNav').children.length,1,'custom form lost');
 assert.deepEqual([...d.querySelectorAll('.v27-nav-group')].map(e=>e.textContent),['현장 업무','자료·기록','운영 관리']);
 click(width<901?'.v19-bottom [data-v19-page=weekly]':'#v12RiskNav');await pause(450);
 assert(isActive('weekly'));assert(isActive('v12PanelLookup'),'risk must open list');assert.equal(el('weekly').dataset.v27Mode,'lookup');
 assert.equal(q('.v27-work-nav').querySelectorAll('[data-v12-mode]').length,4);assert.equal(q('.v27-work-nav button').dataset.v12Mode,'lookup');
 el('v10WeekPicker').value='2026-11-16';el('v10WeekPicker').dispatchEvent(new w.Event('change',{bubbles:true}));await pause(300);
 assert(isActive('v12PanelLookup'),'past week must remain in lookup');assert.equal(el('v8RiskWeek').value,'2026-11-16');
 click('[data-v12-mode=write]');await pause(350);assert(isActive('v12PanelWrite'));assert.equal(d.querySelectorAll('#rw').length,1);
 el('rw').value='작성 중 테스트';click('[data-v12-mode=lookup]');await pause(200);click('[data-v12-mode=write]');await pause(250);assert.equal(el('rw').value,'작성 중 테스트');
 if(role==='USER'){w.v24Saved('risk',{id:7,period_start:'2026-11-23'},'사진 없이 저장','1','10');assert(q('#v24Receiptrisk .v27-after-save'));click('#v24Receiptrisk .v27-after-save');await pause(250);assert(isActive('v12PanelCompose'));assert.equal(el('v10WeekPicker').value,'2026-11-23');}
 click(width<901?'.v27-bottom-create':'.v27-create');assert(el('v27CreateDialog').open);
 assert.equal(!!q('[data-v27-create=action]'),role==='MANAGER');
 click('[data-v27-create=tbm]');await pause(200);assert(isActive('tbm')&&isActive('v7_tbm_write'));assert(!el('v27CreateDialog').open);
 click(width<901?'.v19-bottom [data-v19-page=tbm]':'#v12TbmNav');await pause(200);assert(isActive('v7_tbm_lookup'));
 click('#v12RiskNav');await pause(300);el('v10WeekPicker').value='2026-11-23';w.v12ChangeWeek();w.v12ShowMode('compose');await pause(400);
 assert(isActive('v12PanelCompose'));assert(q('#v25InboxRows .v25-inbox-row'));assert.equal(el('v16CompanyQueue').parentElement.id,'v12PanelCompose');
 if(role==='CONTRACTOR_MANAGER'){click('#v16CompanyQueue button.v16-accept');await pause(350);assert(w._calls.some(x=>x[1]==='/api/v16/contractor/decision'));assert.match(el('v16CompanyQueue').textContent,/원청 취합 대기/);}
 if(role==='MANAGER'){assert.equal(el('v16ApproverSetup').parentElement.className.includes('v20-route-settings'),true);assert.equal(el('v7SubmitWeekly').disabled,false);}
 click('[data-v12-mode=document]');await pause(300);assert(isActive('v12PanelDocument'));if(width<901)assert(q('.v20-doc-list').open);
 w.reviewUi.selectWeekly(12);await pause(300);assert(q('.v16-document-trail'));assert(isActive('v7WeeklyDetailsCard'));
 markedWidth=width<901?1280:390;for(const fn of mediaListeners)fn({matches:markedWidth<=900});await pause(250);assert.equal(q('.v12-task-tabs').parentElement.className,'v27-work-nav');assert.equal(d.querySelectorAll('#v16CompanyQueue').length,1);
 assert.deepEqual(errors,[]);console.log('PASS V28 DOM',role,width);
 }finally{w.close();}
}
