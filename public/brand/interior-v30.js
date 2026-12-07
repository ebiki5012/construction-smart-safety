/* SM V30: workspace presentation only. Keep original controls, IDs, event handlers and permission checks. */
(()=>{
'use strict';
const id=k=>document.getElementById(k),q=(s,r=document)=>r.querySelector(s);
const app=id('app');
function heading(before,num,title,description){
 if(!before?.parentElement)return;
 const div=document.createElement('div');div.className='sm30-section full';
 div.innerHTML='<span class="sm30-section-number">'+num+'</span><div><strong>'+title+'</strong><small>'+description+'</small></div>';
 before.before(div);
}
function field(key,span){const n=id(key);if(!n)return;const parent=n.parentElement;parent.classList.add('sm30-field','sm30-span-'+span);return parent;}
function entry(root,fields,sections){
 const el=id(root);if(!el)return;const form=q('.form',el);if(!form)return;
 el.classList.add('sm30-entry');form.classList.add('sm30-entry-grid');
 // Remove the previous cosmetic headings, including those moved into the mobile date box.
 el.querySelectorAll('.v28-form-section').forEach(n=>n.remove());
 for(const [key,span] of Object.entries(fields))field(key,span);
 for(const [key,num,title,desc] of sections){let f=key==='rating'?q('.v20-risk-pair',el):id(key)?.parentElement;heading(f,num,title,desc);}
}
entry('v7_risk_write',{rd:2,riskPeriodStart:2,riskPeriodEnd:2,riskContractor:3,riskCategory:3,ra:2,rw:4,rh:6,rf:3,rs:3,rm:6},[
 ['riskContractor','01','작업 기본정보','협력업체, 공종 및 작업 위치를 지정합니다.'],
 ['ra','02','유해·위험요인','작업명과 실제 위험 상황을 입력합니다.'],
 ['rating','03','위험도 산정','빈도 × 강도 · 현장별 평가 기준 적용'],
 ['rm','04','감소대책','위험을 낮추기 위한 조치와 안전수칙을 작성합니다.']
]);
entry('v7_tbm_write',{td:3,tbmContractor:3,tt:2,tw:2,tp:2,tr:6,th:6,tm:6},[
 ['td','01','회의 기본정보','안전회의 일자와 참여 업체를 지정합니다.'],
 ['tt','02','작업 및 참석 현황','작업팀, 작업명 및 실제 참석 인원'],
 ['tr','03','위험요인 및 안전대책','필요하면 등록된 위험성평가를 연결합니다.']
]);
entry('v8ActionForm',{issueText:6,actionContractor:6,ai:6,am:3,ad:3,ar:6,actionBeforePhotos:6},[
 ['issueText','01','지적사항','현장에서 발견한 위험·불량 상태'],
 ['actionContractor','02','조치 계획 및 담당','조치 담당 업체, 내용 및 이행 기한'],
 ['actionBeforePhotos','03','현장 사진','조치 전 상태를 기록합니다.']
]);
for(const key of ['riskPhotos','tbmPhotos']){const n=id(key);n?.closest('.section')?.classList.add('sm30-attachments');}
const titles={v7_tbm_write:['새 TBM 작성','작업 전 안전회의 내용과 참석 현황을 등록합니다.'],v8ActionForm:['새 지적사항 등록','지적사항부터 조치 완료까지 같은 기록으로 관리합니다.']};
for(const [key,[title,desc]] of Object.entries(titles)){const el=id(key);if(!el)continue;const h=q('h3',el);if(h)h.textContent=title;if(key==='v7_tbm_write'&&h){const p=document.createElement('p');p.className='sm30-intro';p.textContent=desc;h.after(p);}}
for(const [s,title] of [['#v7_risk_lookup>.card>h3','주차별 업체 현황'],['#v7_tbm_lookup .record-filter h3','TBM 기록 검색'],['#history .card>h3','안전관리 기록 검색']]){const h=q(s);if(h)h.textContent=title;}
for(const f of app.querySelectorAll('.record-filter, #history>.card, #library>.card'))f.classList.add('sm30-filter-card');
for(const [sel,title] of [['#historyCount','검색 결과'],['#v15LibrarySummary','사진 검색 결과']]){const box=q(sel);if(!box)continue;const head=document.createElement('div');head.className='sm30-results-title';head.textContent=title;box.before(head);}
const descs={lookup:'업체별 기록과 기간별 조회',write:'위험요인·빈도·강도·감소대책',compose:'업체별 제출·결재 현황',document:'진행·확정된 결재 문서'};
for(const b of q('#weekly .v27-work-nav')?.querySelectorAll('[data-v12-mode]')||[]){const note=document.createElement('small');note.className='sm30-tab-note';note.textContent=descs[b.dataset.v12Mode]||'';b.append(note);}
id('releaseVersion').textContent='V31 · SM WORKSPACE';
})();
