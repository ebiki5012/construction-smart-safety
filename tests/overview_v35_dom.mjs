import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{JSDOM,VirtualConsole}=require(process.env.JSDOM_PATH||'jsdom');
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(fs.readFileSync(process.argv[2],'utf8'),{url:'http://localhost',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){w.matchMedia=q=>({matches:false,media:q,addEventListener(){},removeEventListener(){},addListener(){}});w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};}});
const w=dom.window,d=w.document,el=id=>d.getElementById(id),pause=ms=>new Promise(r=>setTimeout(r,ms));
const change=(id,val)=>{el(id).value=val;el(id).dispatchEvent(new w.Event('change',{bubbles:true}));};
const visible=()=>[...d.querySelectorAll('[data-v35-site-row]')].filter(x=>!x.hidden);
const verify=async(f,t)=>{await pause(30);assert.equal(el('historyFrom').value,f);assert.equal(el('historyTo').value,t);assert.equal(w._historyCalls.at(-1).from,f);assert.equal(w._historyCalls.at(-1).to,t);};
try{
 await pause(400);assert.equal(visible().length,4);assert.match(visible()[0].textContent,/신대방동/);assert.equal(d.querySelectorAll('.v35-dashboard-detail').length,2);assert.equal(d.querySelectorAll('.v35-dashboard-detail[open]').length,0);assert(el('v35SiteOverview').nextElementSibling.matches('.v35-dashboard-detail'));
 el('v35SiteSearch').value='미사';el('v35SiteSearch').dispatchEvent(new w.Event('input'));assert.equal(visible().length,1);
 el('v35SiteSearch').value='';el('v35NeedWork').checked=true;el('v35NeedWork').dispatchEvent(new w.Event('change'));assert.equal(visible().length,2);
 el('v35NeedWork').checked=false;change('v35SiteStatus','완료');assert.equal(visible().length,1);
 w.show('history');await pause(50);assert.equal(el('historySite').value,'all');
 change('historyBase','2026-11-15');await verify('2026-11-01','2026-11-30');assert.match(el('historyCount').textContent,/6건/);
 change('historyFrom','2024-02-17');await verify('2024-02-01','2024-02-29');assert.match(el('historyCount').textContent,/3건/);
 change('historyPeriod','day');change('historyBase','2026-11-15');await verify('2026-11-15','2026-11-15');
 change('historyFrom','2026-10-12');await verify('2026-10-12','2026-10-12');
 change('historyPeriod','custom');change('historyFrom','2026-11-01');change('historyTo','2026-11-30');await verify('2026-11-01','2026-11-30');
 change('historyFrom','2026-12-01');assert.match(el('historyCount').textContent,/확인하세요/);assert.equal(el('historyTable').textContent,'');
 change('historyPeriod','all');await verify('','');assert.match(el('historyCount').textContent,/15건/);
 change('historyPeriod','month');change('historyBase','2026-11-15');await verify('2026-11-01','2026-11-30');
 // A late previous response must never replace the most recent query.
 const oldFetch=w.fetch;let release;w.fetch=async(url,opt)=>{if(String(url).includes('/api/history?')&&String(url).includes('from=2026-10-01'))await new Promise(r=>release=r);return oldFetch(url,opt);};
 change('historyBase','2026-10-12');change('historyBase','2026-11-15');await verify('2026-11-01','2026-11-30');release();await pause(50);assert.match(el('historyCount').textContent,/2026-11-01 ~ 2026-11-30 · 조회 결과 6건/);w.fetch=oldFetch;
 w.show('dashboard');await pause(100);d.querySelector('[data-v24-site="2"]').click();await pause(100);assert.equal(el('site').value,'2');assert(!el('v35SiteOverview'));assert.match(el('v24Dashboard').textContent,/미사 현장/);
 assert.deepEqual(errors,[]);console.log('PASS V35 DOM: month/day/base/start, leap year, custom/all, invalid dates, stale requests, aggregate/filter/details/site navigation');
}finally{w.close();}
