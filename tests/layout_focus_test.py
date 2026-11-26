"""UI regression in restricted Chromium: inline actual sources; use mock storage/loopback response.
Run with Python Playwright + Chromium installed. Does not test browser persistent storage or actual model.
"""
from playwright.sync_api import sync_playwright
from pathlib import Path
import os, json, io
from openpyxl import Workbook
base=Path(__file__).resolve().parents[1]
s=(base/'index.html').read_text(encoding='utf-8')
for n in ['legacy.css','modern.css','studio.css']:s=s.replace(f'<link rel="stylesheet" href="src/{n}">','<style>'+(base/'src'/n).read_text(encoding='utf-8')+'</style>')
for n in ['core.js','course-import.js','modern-ui.js','app.js']:s=s.replace(f'<script src="src/{n}"></script>','<script>'+(base/'src'/n).read_text(encoding='utf-8').replace('</script>','<\\/script>')+'</script>')
mock='''<script>const mem=window.__mem||{};window.__mem=mem;Object.defineProperty(window,"localStorage",{configurable:true,value:{getItem:k=>mem[k]??null,setItem:(k,v)=>{mem[k]=String(v)},removeItem:k=>delete mem[k]}});window.fetch=async(url,opts)=>url==="/api/backup"?({ok:true,json:async()=>opts?.method==="POST"?({at:new Date().toISOString()}):({at:null,data:null})}):({ok:false,json:async()=>({error:"unavailable"})});</script>'''
s=s.replace('<head>','<head>'+mock)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'],headless=True)
 page=b.new_page(viewport={'width':1774,'height':864});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.clock.install();page.set_content(s);dlg=page.locator('#modernDialog');dlg.wait_for(state='visible');assert not page.locator('#coachMask').is_visible();page.screenshot(path=str(base.parent/'v33-questionnaire.png'))
 dlg.get_by_role('button',name='稍后设置').click();page.locator('#coachMask').wait_for(state='visible');assert not dlg.is_visible();page.locator('#coachNext').click();page.locator('#coachNext').click();page.locator('#coachNext').click();assert not page.locator('#coachMask').is_visible()
 def rect(sel):return page.locator(sel).bounding_box()
 def check_today():
  left,right=rect('.today-grid>.v2-stack:first-child'),rect('.today-grid>.v2-stack:last-child')
  assert abs(left['y']-right['y'])<.1 and abs(left['height']-right['height'])<.1,(left,right)
  assert abs(rect('.today-overview')['height']-rect('.today-next')['height'])>50
  for side in [('.today-overview','.today-tasks','.today-courses'),('.today-next','.today-budget','.today-goals')]:
   a=rect(side[0]); assert all(abs(a['x']-rect(x)['x'])<.1 and abs(a['width']-rect(x)['width'])<.1 for x in side)
   for x,y in zip(side,side[1:]):
    r1,r2=rect(x),rect(y);assert abs(r2['y']-r1['y']-r1['height']-18)<.1,(r1,r2)
  l,r=rect('.today-courses'),rect('.today-goals');assert abs(l['y']+l['height']-r['y']-r['height'])<.1
  return [rect(x) for x in ['.today-overview','.today-next','.today-tasks','.today-budget','.today-courses','.today-goals']]
 page.wait_for_timeout(500);empty=check_today();page.screenshot(path=str(base.parent/'v33-empty-today.png'));print('PASS empty asymmetric Bento envelope aligned, questionnaire then guide, explicit skip')
 # A fresh zero-task session can be started without a task, persisted as a measured record.
 page.locator('#btnFocusStart').click();page.locator('#freeFocusName').fill('自由阅读');page.locator('#freeFocusMinutes').fill('1');page.locator('#freeFocusMode').select_option('countdown');page.locator('#freeFocusStart').click();assert page.locator('#focusTime').inner_text() in ('01:00','00:59');page.locator('#fMini').click();assert page.locator('.focus-card.compact').is_visible();page.screenshot(path=str(base.parent/'v33-mini-focus.png'));page.clock.fast_forward(61000);assert page.locator('#fResume').is_visible();assert page.locator('#focusTime').inner_text()=='00:00';page.locator('#fDone').click();page.clock.run_for(500);saved=json.loads(page.evaluate('localStorage.getItem("study-planner-test-v1")'));assert not saved['tasks'];assert len(saved['sessions'])==1 and saved['sessions'][0]['taskId']=='' and saved['sessions'][0]['minutes']==1;print('PASS no-task countdown, mini, expiry and real ledger record')
 page.locator('[data-module=ledger]').click();page.clock.run_for(1000);assert page.locator('.ledger-record-table tbody tr').count()==1;assert page.locator('.usage-table tbody tr').count()>=1;coords=[rect(x) for x in ['.ledger-overview','.ledger-usage','.ledger-categories','.ledger-records']];assert all(abs(x['x']-coords[0]['x'])<.1 and abs(x['width']-coords[0]['width'])<.1 for x in coords);page.clock.run_for(3500);page.screenshot(path=str(base.parent/'v33-ledger.png'),full_page=True,animations='disabled');print('PASS ledger full-width sections and actual record')
 page.locator('[data-module=home]').click();page.clock.run_for(1000);left,right=rect('#view'),rect('#wbRight');assert abs(left['y']-right['y'])<.1 and abs(left['height']-right['height'])<.1;page.screenshot(path=str(base.parent/'v33-empty-plan.png'));print('PASS empty plan outer columns aligned')
 page.locator('[data-module=schedule]').click();page.clock.run_for(1000);assert '作息待确认' in page.locator('.course-summary').inner_text();assert '待输入' in page.locator('.course-period').first.inner_text();page.locator('#courseImport').click();page.locator('#courseText').fill('<table><tr><td>节次</td><td>星期一</td><td>星期二</td></tr><tr><td>第1-2节<br>09:15-10:50</td><td>课程设计<br>1-22周[1-2节]</td><td></td></tr><tr><td>第3-4节<br>11:10-12:45</td><td></td><td>英语<br>1-22周[3-4节]</td></tr></table>');page.locator('#coursePaste').click();assert page.locator('#courseClock input').count()==4
 monday=page.evaluate("(()=>{const d=new Date();d.setDate(d.getDate()-(d.getDay()+6)%7);return d.toLocaleDateString('sv-SE')})()");page.locator('#importTerm').fill(monday);page.locator('#courseVerified').check();page.locator('#courseClock [data-period="1"][data-time-edge="0"]').fill('09:25');page.locator('#courseClock [data-period="1"][data-time-edge="0"]').dispatch_event('change');assert not page.locator('#courseVerified').is_checked();page.locator('#courseVerified').check();assert page.locator('#courseCommit').is_enabled();page.locator('#courseCommit').click();assert '09:25' in page.locator('.course-period').first.inner_text();assert page.locator('.course-event').count()==2
 page.locator('#courseClockEdit').click();page.locator('[data-clock="1"][data-edge="0"]').fill('09:30');page.locator('[data-clock="2"][data-edge="0"]').fill('09:30');page.locator('#clockSave').click();assert '09:30' in page.locator('.course-period').first.inner_text();assert '09:30' in page.locator('.course-event').first.inner_text();page.clock.run_for(1000);page.screenshot(path=str(base.parent/'v33-clock.png'));print('PASS detected non-08:00 school clock, edit in preview invalidates confirmation, later manual edit affects course')
 page.locator('[data-module=today]').click();page.clock.run_for(1000)
 # Create many actual tasks via the app's original import interface, never pre-process the layout.
 day=page.evaluate('new Date().toLocaleDateString("sv-SE")');data={'version':5,'tasks':[{'id':'bulk-'+str(i),'kind':'daily','title':'学习任务 '+str(i),'subject':'数学','need':5,'cycleDays':0,'status':'todo','priority':'P1','createdDate':day,'plannedDate':day,'pins':[],'doneDates':[],'logs':[],'skipDates':[]} for i in range(24)],'classes':[],'vacations':[],'makeups':[],'profile':{'configured':True,'dailyBudgetMinutes':240,'focusMinutes':25},'sessions':[]}
 page.once('dialog',lambda d:d.accept());page.locator('#fileInput').set_input_files({'name':'bulk.json','mimeType':'application/json','buffer':json.dumps(data,ensure_ascii=False).encode()});page.clock.run_for(1000);assert page.locator('.v2-bubble').count()==24;full=check_today();assert all(abs(x[k]-y[k])<.1 for x,y in zip(empty,full) for k in ('x','y','width','height')),(empty,full);assert page.locator('.today-tasks .panel-scroll').evaluate('el=>el.scrollHeight>el.clientHeight');assert page.locator('.today-overview .v2-bubbles').evaluate('el=>el.scrollHeight>el.clientHeight');page.screenshot(path=str(base.parent/'v33-many-today.png'),animations='disabled');print('PASS 24 tasks: same exact empty/populated panel rectangles; internal scrolling')
 page.locator('[data-module=home]').click();page.clock.run_for(1000);l2,r2=rect('#view'),rect('#wbRight');assert all(abs(x[k]-y[k])<.1 for x,y in [(left,l2),(right,r2)] for k in ('x','y','width','height'));print('PASS plan empty/populated same outer dimensions')
 assert not errors,errors
 b.close()
