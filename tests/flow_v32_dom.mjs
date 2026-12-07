// Connected workflow in the offline demonstration with the real client code.
import assert from 'node:assert/strict';import fs from 'node:fs';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{JSDOM,VirtualConsole}=require(process.env.JSDOM_PATH||'jsdom');
const preview=process.argv[2];if(!preview)throw Error('Usage: node tests/flow_v32_dom.mjs <preview.html>');
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(fs.readFileSync(preview,'utf8'),{url:'http://localhost',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){w.matchMedia=q=>({matches:true,media:q,addEventListener(){},removeEventListener(){},addListener(){}});w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};}});
const w=dom.window,d=w.document,el=x=>d.getElementById(x),pause=ms=>new Promise(r=>setTimeout(r,ms)),click=s=>{const n=d.querySelector(s);assert(n,s);n.click();};
try{
 await pause(650);assert.match(el('v32FlowRows').textContent,/동양철근/);w.v12TbmTab('write');await pause(350);
 el('tbmContractor').value='5';el('tbmContractor').dispatchEvent(new w.Event('change',{bubbles:true}));click('#v32Load');await pause(120);assert.equal(d.querySelectorAll('#v32Options input[type=checkbox]').length,2);d.querySelectorAll('#v32Options input').forEach(n=>n.checked=true);click('#v32Options [data-apply]');assert.match(el('th').value,/추락/);assert.match(el('th').value,/낙하/);assert.equal(w.v32TbmSource().risk_ids.length,2);
 el('tp').value='8';await w.saveTbm();await pause(350);assert.equal(w.v32TbmSource(),null);const call=w._calls.find(x=>x[0]==='POST'&&x[1]==='/api/tbms');assert.equal(JSON.parse(call[2]).approved_source.risk_ids.length,2);
 w.v12TbmTab('lookup');await pause(400);el('tbmRange').value='all';w.changeRecordRange('tbm');await pause(200);w.v8ShowTbm(45);await pause(150);assert.match(d.querySelector('.v32-detail').textContent,/현재 유효한 승인/);click('.v32-detail [data-issue]');await pause(200);assert.equal(w.v32ActionSource(),45);el('issueText').value='연결 테스트 지적';await w.saveAction();await pause(150);const action=w._calls.find(x=>x[0]==='POST'&&x[1]==='/api/actions');assert.equal(JSON.parse(action[2]).source_tbm_id,45);assert.equal(w.v32ActionSource(),null);assert.deepEqual(errors,[]);
 console.log('PASS V32 DOM: dashboard, multiple approved assessment items copied and saved, linked finding creation, successful clear (offline API)');
}finally{w.close();}
