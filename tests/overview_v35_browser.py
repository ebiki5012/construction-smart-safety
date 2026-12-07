from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
preview=Path(sys.argv[1]).resolve()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 for width in [1440,390,320]:
  p=b.new_page(viewport={'width':width,'height':1000},locale='ko-KR',timezone_id='Asia/Seoul')
  errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(preview.as_uri());p.wait_for_selector('#v35SiteOverview')
  assert p.locator('[data-v35-site-row]:visible').count()==4
  assert '신대방동' in p.locator('[data-v35-site-row]').first.inner_text()
  assert p.locator('.v35-dashboard-detail').count()==2
  assert p.locator('.v35-dashboard-detail[open]').count()==0
  assert p.locator('#v35SiteOverview').evaluate("(e)=>e.nextElementSibling.matches('.v35-dashboard-detail')")
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  if width==1440:p.screenshot(path='/tmp/v35-desktop.png',full_page=True)
  if width==390:p.screenshot(path='/tmp/v35-mobile.png',full_page=True)
  p.locator('#v35SiteSearch').fill('미사');assert p.locator('[data-v35-site-row]:visible').count()==1
  p.locator('#v35SiteSearch').fill('');p.locator('#v35NeedWork').check();assert p.locator('[data-v35-site-row]:visible').count()==2
  p.locator('#v35NeedWork').uncheck();p.locator('#v35SiteStatus').select_option('완료');assert p.locator('[data-v35-site-row]:visible').count()==1
  p.locator('#v35SiteStatus').select_option('');p.evaluate("show('history')");p.wait_for_selector('#history:not(.hidden)')
  def change(id,value):
   p.locator('#'+id).fill(value);p.locator('#'+id).dispatch_event('change')
  def verify(f,t):
   p.wait_for_function("(r)=>window._historyCalls.at(-1)?.from===r[0]&&window._historyCalls.at(-1)?.to===r[1]",arg=[f,t])
   assert p.locator('#historyFrom').input_value()==f
   assert p.locator('#historyTo').input_value()==t
  change('historyBase','2026-11-15');verify('2026-11-01','2026-11-30')
  change('historyFrom','2024-02-17');verify('2024-02-01','2024-02-29')
  p.locator('#historyPeriod').select_option('day');change('historyBase','2026-11-15');verify('2026-11-15','2026-11-15')
  change('historyFrom','2026-10-12');verify('2026-10-12','2026-10-12')
  p.locator('#historyPeriod').select_option('custom');change('historyFrom','2026-11-01');change('historyTo','2026-11-30');verify('2026-11-01','2026-11-30')
  if width==1440:p.screenshot(path='/tmp/v35-history.png',full_page=True)
  p.locator('#historyPeriod').select_option('all');verify('','')
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  p.evaluate("show('dashboard')");p.wait_for_selector('#v35SiteOverview')
  p.locator('[data-v24-site="2"]').click();p.wait_for_function("document.getElementById('site').value==='2' && !document.getElementById('v35SiteOverview')")
  assert not errors,errors
  print(f'PASS V35 browser {width}px: whole-site summary/filter/navigation and day/month/custom/all dates')
  p.close()
 b.close()
