/* V27: flat navigation, list-first workspaces and one set of existing controls.
 * This file never creates a second form, approval endpoint or permission.
 */
(()=>{
'use strict';
const el=id=>document.getElementById(id),app=el('app'),weekly=el('weekly'),nav=app.querySelector('.nav');
const mq=matchMedia('(max-width:900px)'),tabs=weekly.querySelector('.v12-task-tabs');
const panel=name=>el('v12Panel'+name[0].toUpperCase()+name.slice(1));
const mode=()=>['lookup','write','compose','document','template'].find(n=>!panel(n).classList.contains('hidden'));
const current=()=>app.querySelector('.page:not(.hidden)')?.id;
const available=p=>{const b=nav.querySelector('button[data-p="'+p+'"]');return !!b&&!b.hidden&&!b.classList.contains('hidden')&&b.style.display!=='none';};
const role=()=>siteContext?.role||'';
const canManage=()=>typeof v8IsManager==='function'&&v8IsManager();
const labelCompose=()=>role()==='USER'?'업체 제출':role()==='CONTRACTOR_MANAGER'?'업체 승인':['ADMIN','MANAGER','SAFETY_MANAGER'].includes(role())?'취합·상신':'업체 현황';
const scrollTop=()=>window.scrollTo({top:0,behavior:'instant'});
const labels={dashboard:'홈',weekly:'위험성평가',tbm:'TBM',action:'지적·조치',board:'공지·안전자료',history:'통합 기록',library:'사진 보관함',companies:'업체·사용자',admin:'관리자 설정'};
const paths={dashboard:'M3 10l9-7 9 7v10h-6v-6H9v6H3z',weekly:'M7 3h10v4H7z M5 5H3v16h18V5h-2 M7 12h10 M7 16h7',tbm:'M4 4h16v13H9l-5 4z M8 9h8 M8 13h6',action:'M12 3 2 20h20z M12 9v4 M12 16v1',board:'M4 4h16v16H4z M8 8h8 M8 12h8',history:'M6 3h12v18H6z M9 8h6 M9 12h6 M9 16h6',library:'M3 4h18v16H3z M3 16l5-5 4 4 3-3 6 6',companies:'M3 21V4h12v17 M15 9h6v12 M7 8h4 M7 12h4 M7 16h4',admin:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2',plus:'M12 5v14 M5 12h14',more:'M4 6h16 M4 12h16 M4 18h16'};
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';
// Retain original buttons (and their visibility rules/listeners).
for(const [p,name] of Object.entries(labels)){
 const b=nav.querySelector('button[data-p="'+p+'"]');if(!b)continue;
 const unread=b.querySelector('#v21NavUnread');b.replaceChildren();b.insertAdjacentHTML('afterbegin',icon(p)+'<span>'+name+'</span>');if(unread)b.append(unread);
}
function group(before,title){const n=document.createElement('div');n.className='v27-nav-group';n.textContent=title;nav.querySelector('button[data-p="'+before+'"]')?.before(n);return n;}
const groups=[group('weekly','현장 업무'),group('board','자료·기록'),group('companies','운영 관리')];
const byKey=k=>nav.querySelector('button[data-p="'+k+'"]');
// The old sidebar interleaved management between field tools. Reorder existing nodes.
nav.append(byKey('dashboard'),groups[0],byKey('weekly'),byKey('tbm'),byKey('action'),el('dynamicNav'),groups[1],byKey('board'),byKey('history'),byKey('library'),groups[2],byKey('companies'),byKey('admin'));
const customLabel=document.createElement('div');customLabel.className='v27-custom-label';customLabel.textContent='추가 현장 양식';el('dynamicNav').before(customLabel);
const createBtn=document.createElement('button');createBtn.type='button';createBtn.className='v27-create';createBtn.innerHTML=icon('plus')+'<span>새 기록 작성</span>';nav.before(createBtn);
// A single launcher is also available from the mobile bottom bar.
const dialog=document.createElement('dialog');dialog.id='v27CreateDialog';dialog.innerHTML='<div class="v27-dialog-head"><div><h2>새 기록 작성</h2><p>작성할 업무를 선택하세요.</p></div><button type="button" data-v27-close aria-label="닫기">×</button></div><div id="v27CreateOptions"></div>';app.append(dialog);
const entries=[['weekly','위험성평가','위험요인과 감소대책 등록'],['tbm','TBM','작업 전 안전회의 기록'],['action','지적사항','사진과 조치 담당자 등록']];
function openCreate(){
 if(!requireSite())return;
 const opts=entries.filter(([p])=>available(p)&&(p!=='action'||canManage()));
 el('v27CreateOptions').innerHTML=opts.length?opts.map(([p,title,desc])=>'<button type="button" data-v27-create="'+p+'">'+icon(p)+'<span><strong>'+title+'</strong><small>'+desc+'</small></span><b aria-hidden="true">›</b></button>').join(''):'<p>현재 작성할 수 있는 업무가 없습니다.</p>';
 if(!dialog.open)dialog.showModal();
}
dialog.addEventListener('click',e=>{if(e.target===dialog||e.target.closest('[data-v27-close]')){dialog.close();return;}const p=e.target.closest('[data-v27-create]')?.dataset.v27Create;if(!p||!available(p))return;dialog.close();if(p==='weekly')v12OpenWorkspace('write');else if(p==='tbm')v12TbmTab('write');else if(p==='action'&&canManage())v8ActionTab('register');closeMenu();scrollTop();});
createBtn.onclick=openCreate;
const bottom=app.querySelector('.v19-bottom'),plus=document.createElement('button');plus.type='button';plus.className='v27-bottom-create';plus.innerHTML=icon('plus')+'<span>작성</span>';plus.onclick=openCreate;bottom.insertBefore(plus,bottom.querySelector('[data-v19-page=more]'));
function closeMenu(){if(app.querySelector('.side').classList.contains('v8-nav-open'))el('v8MobileMenu').click();}
for(const p of ['weekly','tbm']){const b=bottom.querySelector('[data-v19-page="'+p+'"]');b.addEventListener('click',e=>{e.stopImmediatePropagation();if(!available(p))return;byKey(p).click();closeMenu();scrollTop();},true);}
nav.addEventListener('click',e=>{if(!e.target.closest('button'))return;closeMenu();scrollTop();});
const titles={lookup:'평가 기록',write:'새 평가 작성',document:'결재 문서'};
for(const b of tabs.querySelectorAll('button')){
 const n=b.dataset.v12Mode;
 // Keep spans for V25's role-aware compose text updates, drop outdated step numbers.
 b.querySelector('.v13-step')?.remove();
 const name=titles[n]||labelCompose();for(const t of b.querySelectorAll('.v20-tab-label,.v20-desktop-label'))t.textContent=name;
 b.setAttribute('aria-label',name);
}
for(const m of ['lookup','write','compose','document'])tabs.append([...tabs.querySelectorAll('button')].find(b=>b.dataset.v12Mode===m));
const heads={write:['새 위험성평가','현장 작업에 해당하는 위험요인과 감소대책을 작성하세요.'],lookup:['주차별 평가 기록','업체별 기록과 작성 상태를 확인하세요.'],template:['표준평가 불러오기','해당 공종의 평가를 선택해 작성에 활용하세요.']};
for(const [m,[title,desc]] of Object.entries(heads)){const h=panel(m).querySelector('.v12-panel-heading');h.querySelector('h3').textContent=title;h.querySelector('p').textContent=desc;}
const weekBar=weekly.querySelector('.v12-week-toolbar'),week=el('v10WeekPicker');
const navRow=document.createElement('div');navRow.className='v27-work-nav';weekly.insertBefore(navRow,weekBar);navRow.append(tabs);
const weekDisplay=document.createElement('div');weekDisplay.className='v27-week-display';weekDisplay.innerHTML='<span id="v27WeekLabel"></span><small>월요일부터 일요일까지</small>';weekBar.prepend(weekDisplay);
const weekTools=document.createElement('div');weekTools.className='v27-week-tools';weekBar.append(weekTools);
for(const [shift,label] of [[-7,'‹ 이전 주'],[0,'이번 주'],[7,'다음 주 ›']]){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{const d=new Date((shift===0?v7Monday():week.value||v7Monday())+'T12:00:00');d.setDate(d.getDate()+shift);week.value=localDate(d);v12ChangeWeek();};weekTools.append(b);}
function localDate(d){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
function dateLabel(){const a=week.value||v7Monday(),end=new Date(a+'T12:00:00');end.setDate(end.getDate()+6);el('v27WeekLabel').textContent=a.replaceAll('-','.')+' ~ '+localDate(end).slice(5).replace('-','.');}
const change=window.v12ChangeWeek;window.v12ChangeWeek=function(...args){const was=mode(),result=change.apply(this,args);dateLabel();if(was==='lookup'){if(mode()!=='lookup')v12ShowMode('lookup');else{el('v8RiskWeek').value=week.value;loadV8RiskWeek();}}return result;};
// Use one visible week selector; legacy field remains synchronized for existing APIs.
el('v8RiskWeek').parentElement.classList.add('v27-duplicate-week');el('v7WeekStart').parentElement.classList.add('v27-duplicate-week');
const routeBox=document.querySelector('.v20-route-settings'),setup=el('v16ApproverSetup'),queue=el('v16CompanyQueue'),compose=panel('compose');
const side=weekly.querySelector('.v12-document-sidebar'),main=weekly.querySelector('.v12-main-layout'),content=weekly.querySelector('.v12-content-column');
const focus=el('v12Focus'),doc=panel('document'),listBox=weekly.querySelector('.v20-doc-list');
const configLink=compose.querySelector('.v20-settings-link');
const docLink=doc.querySelector('.v20-settings-link');
const tbmTabs=el('tbm').querySelector('.v12-sub-tabs'),actionTabs=el('action').querySelector('.v12-sub-tabs');
for(const [bar,options] of [[tbmTabs,{lookup:'TBM 기록',write:'새 TBM 작성',approvals:'TBM 결재'}],[actionTabs,{open:'미조치·진행',verify:'완료·확인',register:'새 지적 등록'}]])for(const b of bar.querySelectorAll('button'))b.textContent=options[b.dataset.v12Tbm||b.dataset.v12Action];
const riskSave=document.querySelector('button[onclick="saveRisk()"]'),tbmSave=document.querySelector('button[onclick="saveTbm()"]');riskSave.textContent='위험성평가 저장';tbmSave.textContent='TBM 저장';
const receipt=window.v24Saved;window.v24Saved=function(type,row,result,site,user){
 receipt.apply(this,arguments);
 if(type!=='risk'||String(sid)!==site||String(me?.id)!==user)return;
 const box=el('v24Receiptrisk');if(box.classList.contains('hidden'))return;
 const b=document.createElement('button');b.type='button';b.className='v27-after-save';b.textContent=labelCompose()+'으로 이동';b.addEventListener('click',()=>{if(String(sid)!==site||String(me?.id)!==user)return;const savedWeek=String(row.period_start||el('riskPeriodStart').value).slice(0,10);week.value=v10WeekMonday(savedWeek);v12ChangeWeek();v12ShowMode('compose');scrollTop();});box.querySelector('div')?.append(b);
};
let previousMode='',previousPage='';
function sync(){
 const m=mode(),page=current();
 weekly.dataset.v27Mode=m||'lookup';
 // No sidebar / focus / route editor beside routine writing or record searches.
 if(!mq.matches){
   if(tabs.parentElement!==navRow)navRow.append(tabs);
   if(routeBox&&setup.parentElement!==routeBox)routeBox.append(setup);
   if(queue.parentElement!==compose)compose.insertBefore(queue,el('reviewCompose'));
   if(side.parentElement!==main)main.prepend(side);
   if(focus.parentElement!==content)content.prepend(focus);
 }
 if(mq.matches&&tabs.parentElement!==navRow)navRow.append(tabs);
 if(routeBox)routeBox.classList.toggle('hidden',!canManage());
 for(const b of [configLink,docLink])if(b)b.classList.toggle('hidden',!canManage());
 const active=page==='weekly'?m:null;
 if(active==='document'&&previousMode!=='document'&&mq.matches)listBox.open=true;
 if((active&&active!==previousMode||page!==previousPage)&&!['lookup','document'].includes(active)){scrollTop();}
 previousMode=active;previousPage=page;
 dateLabel();
 const title=el('pt');if(page&&labels[page]&&title.textContent!==labels[page])title.textContent=labels[page];
 customLabel.hidden=!el('dynamicNav').querySelector('button');
 groups[2].hidden=!available('companies')&&!available('admin');
 const canWrite=entries.some(([p])=>available(p)&&(p!=='action'||canManage()));createBtn.hidden=!canWrite;plus.hidden=!canWrite;
 for(const b of nav.querySelectorAll('button[data-p]')){const selected=b.dataset.p===page;if(b.classList.contains('on')!==selected)b.classList.toggle('on',selected);b.setAttribute('aria-current',selected?'page':'false');}
 for(const b of tabs.querySelectorAll('button')){const n=b.dataset.v12Mode;const on=n===m||(n==='write'&&m==='template');if(b.classList.contains('active')!==on)b.classList.toggle('active',on);b.setAttribute('aria-current',on?'page':'false');if(n==='compose'){const name=labelCompose();b.setAttribute('aria-label',name);for(const t of b.querySelectorAll('.v20-tab-label,.v20-desktop-label'))if(t.textContent!==name)t.textContent=name;}}
}
let pending=false;function schedule(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;sync();});}
for(const n of app.querySelectorAll('.page,.v12-task-panel,.nav button[data-p]'))new MutationObserver(schedule).observe(n,{attributes:true,attributeFilter:['class']});
new MutationObserver(schedule).observe(el('who'),{childList:true});new MutationObserver(schedule).observe(el('dynamicNav'),{childList:true});
mq.addEventListener('change',schedule);tabs.addEventListener('click',e=>{if(e.target.closest('[data-v12-mode=document]')&&mq.matches)listBox.open=true;schedule();scrollTop();});week.addEventListener('change',dateLabel);
el('releaseVersion').textContent='V27 · 업무 화면 개편';sync();
})();
