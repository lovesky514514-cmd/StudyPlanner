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
# Capture desktop IPC payloads without requiring a Windows runtime.
s=s.replace('<head>','<head><script>window.__focusStates=[];window.studyDesktop={syncFocus:s=>window.__focusStates.push(s),onFocusAction:f=>window.__focusAction=f,openMini:async()=>true,getStartup:async()=>false,setStartup:async v=>v};</script>')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'],headless=True)
 page=b.new_page(viewport={'width':1366,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.clock.install();page.set_content(s);dlg=page.locator('#modernDialog');dlg.wait_for(state='visible');dlg.get_by_role('button',name='稍后设置').click();page.locator('#coachMask').wait_for(state='visible')
 for _ in range(3):page.locator('#coachNext').click()
 def records():return json.loads(page.evaluate('localStorage.getItem("study-planner-test-v1")'))['sessions']
 def phase():return page.locator('.focus-card').get_attribute('data-phase')
 def state():return page.evaluate('window.__focusStates.at(-1)')
 page.locator('#btnFocusStart').click();page.locator('#freeFocusMode').select_option('pomodoro');assert page.locator('#pomoFields [data-pomo=work]').input_value()=='25';assert page.locator('#pomoFields [data-pomo=short]').input_value()=='5';assert page.locator('#pomoFields [data-pomo=long]').input_value()=='15';assert page.locator('#pomoFields [data-pomo=rounds]').input_value()=='4'
 for field in ['work','short','long']:page.locator('#pomoFields [data-pomo='+field+']').fill('1')
 page.locator('#pomoFields [data-pomo=sound]').uncheck();page.locator('#freeFocusStart').click();assert phase()=='work';assert state()['round']==1;assert len(records())==0
 page.locator('#fPause').click();page.clock.fast_forward(61000);assert phase()=='work' and not state()['running'] and not records();page.locator('#fResume').click()
 page.locator('#fFloat').click();assert page.locator('.focus-card.compact').is_visible()
 for i in range(1,5):
  page.clock.fast_forward(61000);assert phase()==('long' if i==4 else 'short');assert state()['completed']==i and state()['running'];assert len(records())==i and sum(r['minutes'] for r in records())==i
  if i==1:page.evaluate('window.__focusAction("skip")')
  else:page.clock.fast_forward(61000)
  assert phase()=='work' and not state()['running'];assert len(records())==i
  if i<4:page.evaluate('window.__focusAction("toggle")')
 assert state()['round']==1;page.evaluate('window.__focusAction("finish")');assert len(records())==4;assert page.locator('#btnFocusStart').is_visible()
 print('PASS four work rounds, pause, skip via IPC, short and long rest, no rest ledger entries, next cycle, synchronized mini payload')
 page.locator('#btnFocusStart').click();page.locator('#freeFocusMode').select_option('pomodoro');page.locator('#pomoFields [data-pomo=autoWork]').check();page.locator('#freeFocusStart').click();page.clock.fast_forward(61000);assert phase()=='short';page.clock.fast_forward(61000);assert phase()=='work' and state()['running'];page.clock.fast_forward(35000);page.locator('#fDone').click();assert len(records())==6 and sum(r['minutes'] for r in records())==6
 print('PASS auto-next and measured partial work')
 page.locator('#btnFocusStart').click();page.locator('#freeFocusMode').select_option('countdown');page.locator('#freeFocusMinutes').fill('1');page.locator('#freeFocusStart').click();page.clock.fast_forward(61000);assert page.locator('#focusTime').inner_text()=='00:00';assert page.locator('#fResume').is_disabled();page.locator('#fDone').click();assert len(records())==7
 print('PASS standalone countdown stops and records independently')
 assert not errors,errors
 b.close()
