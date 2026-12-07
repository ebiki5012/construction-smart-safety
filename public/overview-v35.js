(()=>{'use strict';
const original=window.v24RenderDashboard;
window.v24RenderDashboard=function(d,all){
 original(d,all);
 if(!all)return;
 const host=document.getElementById('v24Dashboard'),site=document.getElementById('v35SiteOverview');
 if(!site)return;
 const panels=[host.querySelector('.v32-dashboard'),host.querySelector('.op-dashboard')].filter(Boolean);
 for(const [i,panel] of panels.entries()){
  const details=document.createElement('details');details.className='v35-dashboard-detail';
  const summary=document.createElement('summary');summary.textContent=panel.classList.contains('v32-dashboard')?'현장별 업무 연결 상세 (TBM · 점검 · 조치)':'기간별 안전관리 통계 및 보고서';
  details.append(summary);site.parentElement.append(details);details.append(panel);
 }
};
document.getElementById('releaseVersion').textContent='V35 · 통합기록 및 전체현장 홈 개선';
})();
