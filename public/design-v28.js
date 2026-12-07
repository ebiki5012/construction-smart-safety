/* V28 design system. Preserve existing endpoints, ids, roles and workflow. */
(()=>{
'use strict';
const el=id=>document.getElementById(id),app=el('app'),side=app.querySelector('.side'),top=app.querySelector('.top'),site=el('site');
const svg=(path)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
const paths={shield:'M12 3l8 3v6c0 5-3 8-8 10-5-2-8-5-8-10V6z M8 12l3 3 5-6',building:'M3 21V4h12v17 M15 9h6v12 M7 8h4 M7 12h4 M7 16h4',person:'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21v-2a8 8 0 0 1 16 0v2',logout:'M10 3H4v18h6 M14 7l5 5-5 5 M8 12h11'};
const brand=el('brandTitle'),brandWrap=document.createElement('div');brandWrap.className='v28-brand-wrap';brand.before(brandWrap);const mark=document.createElement('span');mark.className='v28-brand-mark';mark.innerHTML=svg(paths.shield);brandWrap.append(brand);
const caption=document.createElement('small');caption.className='v28-brand-caption';caption.textContent='SMART SAFETY · 현장 안전관리';brand.after(caption);
const account=document.createElement('section');account.className='v28-account';side.append(account);
const who=el('who'),avatar=document.createElement('span');avatar.className='v28-avatar';avatar.innerHTML=svg(paths.person);const profileRow=document.createElement('div');profileRow.className='v28-profile-row';profileRow.append(avatar,who);account.append(profileRow);
// Original account buttons remain the same nodes with existing handlers.
const profile=side.querySelector('[data-p="profile"]'),logout=el('logout');
for(const [btn,txt,ico] of [[profile,'계정 설정',paths.person],[logout,'로그아웃',paths.logout]]){btn.innerHTML=svg(ico)+'<span>'+txt+'</span>';account.append(btn);}
const version=el('releaseVersion');account.append(version);version.textContent='V29 · SM DESIGN';
const siteWrap=document.createElement('label');siteWrap.className='v28-site-select';siteWrap.htmlFor='site';site.before(siteWrap);siteWrap.innerHTML='<span>'+svg(paths.building)+'<small>현재 현장</small></span>';siteWrap.append(site);
const title=el('pt'),kicker=document.createElement('div');kicker.className='v28-page-kicker';kicker.textContent='WORKSPACE';title.before(kicker);
function sync(){
 const page=app.querySelector('.page:not(.hidden)')?.id;
 app.dataset.v28Page=page||'';
 const groups={dashboard:'Overview · 현장 현황',weekly:'Field work · 위험성평가',tbm:'Field work · TBM',action:'Field work · 지적·조치',board:'Resources · 자료',history:'Resources · 기록',library:'Resources · 사진',companies:'Administration · 운영',admin:'Administration · 관리',profile:'Account · 내 계정'};
 const newLabel=groups[page]||'Workspace · 현장 업무';
 if(kicker.textContent!==newLabel)kicker.textContent=newLabel;
}
let queued=false;const schedule=()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;sync()})}};
for(const page of app.querySelectorAll('.page'))new MutationObserver(schedule).observe(page,{attributes:true,attributeFilter:['class']});
sync();
// Additional form guidance is independent of field order and validation; no reparenting inputs.
function sectionBefore(id,number,title,sub){
 const input=el(id),field=input?.parentElement;
 if(!field||!field.closest('.form'))return;
 const h=document.createElement('div');h.className='v28-form-section full';h.innerHTML='<span>'+number+'</span><div><strong>'+title+'</strong><small>'+sub+'</small></div>';field.before(h);
}
sectionBefore('riskContractor','01','기본 정보','소속 업체와 공종을 지정합니다.');
sectionBefore('rw','02','작업 및 위험요인','현장 상황과 위험도를 평가합니다.');
sectionBefore('rm','03','감소대책','실행할 안전대책을 작성합니다.');
sectionBefore('td','01','회의 정보','회의 날짜와 참여 업체를 입력합니다.');
sectionBefore('tw','02','오늘의 작업','실제 작업 내용과 참석 인원을 확인합니다.');
sectionBefore('th','03','안전대책','주요 위험요인과 안전수칙을 기록합니다.');
sectionBefore('issueText','01','지적 내용','현장에서 발견한 위험을 기록합니다.');
const updateAccount=()=>{avatar.classList.toggle('v28-avatar-ready',!!who.textContent.trim());};new MutationObserver(updateAccount).observe(who,{childList:true,subtree:true});updateAccount();
})();
