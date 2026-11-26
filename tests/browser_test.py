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
 page=b.new_page(viewport={'width':1366,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(s);page.wait_for_timeout(350)
 dlg=page.locator('#modernDialog'); dlg.wait_for(state='visible'); assert not page.locator('#coachMask').is_visible(); print('PASS questionnaire first')
 for opt in ['语言考试','已经入门','180 分钟','下午','45 分钟','由我决定']:
  dlg.get_by_role('button',name=opt,exact=True).click();dlg.get_by_role('button',name='继续',exact=True).click()
 dlg.locator('textarea[name=detail]').fill('英语单词与阅读')
 dlg.get_by_role('button',name='AI 模型建议').click();page.wait_for_timeout(50);assert '模型未就绪' in dlg.inner_text()
 dlg.get_by_role('button',name='规则建议').click();dlg.get_by_role('button',name='应用',exact=True).click()
 assert not dlg.is_visible();page.locator('#coachMask').wait_for(state='visible');assert '第一步' in page.locator('#coachTitle').inner_text()
 for step in ['第二步','第三步']:
  page.locator('#coachNext').click();assert step in page.locator('#coachTitle').inner_text()
 page.locator('#coachNext').click();assert not page.locator('#coachMask').is_visible();assert page.locator('.v2-bubble').count()==1
 print('PASS first-run questionnaire + fallback + application')
 def add(title,need,subject='专业课'):
  page.locator('[data-v2=add]').first.click();dlg.locator('[name=title]').fill(title);dlg.locator('[name=subject]').fill(subject);dlg.locator('[name=need]').fill(str(need));dlg.get_by_role('button',name='保存',exact=True).click()
 add('专业课复习',40);add('阅读专项',35,'英语');add('数学练习',60,'数学');add('竞赛准备',30,'竞赛')
 assert page.locator('.v2-bubble').count()==5;assert page.locator('.v2-tag.amber').count()>=1
 print('PASS add bubbles; over-budget unplaced')
 def bubble(name):return page.locator('.v2-bubble').filter(has_text=name)
 bubble('数学练习').locator('[data-v2=edit]').click();dlg.locator('[name=need]').fill('25');dlg.get_by_role('button',name='保存',exact=True).click();assert 'blue' in bubble('数学练习').get_attribute('class')
 def log(name,minutes):
  bubble(name).locator('[data-v2=edit]').click();dlg.get_by_role('button',name='补录用时').click();dlg.locator('[name=minutes]').fill(str(minutes));dlg.get_by_role('button',name='记录',exact=True).click()
 log('专业课复习',56);assert 'red' in bubble('专业课复习').get_attribute('class')
 log('阅读专项',24);assert 'green' in bubble('阅读专项').get_attribute('class')
 assert '80' in page.locator('.v2-big').first.inner_text()
 print('PASS edit blue, measured red/green, actual budget')
 bubble('竞赛准备').locator('[data-v2=remove]').click();page.wait_for_timeout(250);assert bubble('竞赛准备').count()==0
 page.locator('[data-v2=undo]').click();assert bubble('竞赛准备').count()==1
 print('PASS delete animation + undo')
 page.locator('[data-module=ledger]').click();assert page.locator('.ledger-record-table tbody tr').count()==2
 page.locator('[data-v2=group]').first.click();assert page.locator('.ledger-record-table tbody tr').count()==1
 page.locator('[data-v2=allGroups]').first.click();assert page.locator('.ledger-record-table tbody tr').count()==2
 print('PASS ledger filtering and real records')
 nav=page.locator('[data-module=home]');before=nav.bounding_box(); header=page.locator('#btnAdd').bounding_box();nav.click();assert page.locator('#btnAddDailyTop').is_visible();assert page.locator('#pageShade').get_attribute('class')=='active'; assert page.locator('.studio-reveal').count()>0; page.wait_for_timeout(900);page.screenshot(path=str(base.parent/'v32-plan.png')); assert nav.bounding_box()==before;assert page.locator('#btnAdd').bounding_box()==header
 page.locator('[data-module=schedule]').click();assert page.locator('.course-grid').is_visible();assert nav.bounding_box()==before;page.wait_for_timeout(850)
 page.locator('#courseImport').click(); wb=Workbook(); ws=wb.active; ws.append(['课程名称','星期','开始节','结束节','教室','起周','止周']);ws.append(['计算机','周五',8,9,'C303',1,20]); buf=io.BytesIO(); wb.save(buf); page.locator('#courseFile').set_input_files({'name':'test.xlsx','mimeType':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','buffer':buf.getvalue()});page.locator('#coursePreview .import-card').wait_for();assert page.locator('#coursePreview .import-name').first.input_value()=='计算机';print('PASS actual XLSX file parsed in Chromium'); page.locator('#courseFile').set_input_files({'name':'portal.xls','mimeType':'application/vnd.ms-excel','buffer':'<table><tr><td>节次</td><td>星期一</td><td>星期二</td></tr><tr><td>第1-2节<br>08:00-09:35</td><td>课程设计<br>21-22周[1-2节]</td><td></td></tr></table>'.encode()});page.wait_for_timeout(200);assert page.locator('#coursePreview .import-name').first.input_value()=='课程设计';assert page.locator('#coursePreview [data-key=w2]').first.input_value()=='22';print('PASS HTML disguised as XLS'); page.locator('#courseText').fill('课程名称,星期,开始节,结束节,教室,起周,止周\n高等数学,周一,1,2,A101,1,20\n英语,周三,6,7,B203,1,20');page.locator('#coursePaste').click();assert page.locator('#coursePreview .import-card').count()==2
 monday=page.evaluate("(()=>{const d=new Date();d.setDate(d.getDate()-(d.getDay()+6)%7);return d.toLocaleDateString('sv-SE')})()")
 page.locator('#importTerm').fill(monday);assert not page.locator('#courseCommit').is_enabled();page.locator('#courseVerified').check();assert page.locator('#courseCommit').is_enabled();page.locator('#coursePreview .import-name').first.fill('高等数学（修改）');assert not page.locator('#courseCommit').is_enabled();page.locator('#courseVerified').check();page.locator('#courseCommit').click();assert page.locator('.course-event').count()==2;page.wait_for_timeout(2400);page.screenshot(path=str(base.parent/'v32-course.png')); print('PASS schedule page, fixed navigation, transitions, CSV import and preview')
 page.locator('#navSettings').click();assert page.locator('#setMask').is_visible();assert page.locator('#setModelCheck').is_visible();assert page.locator('#setExport').is_visible();page.screenshot(path=str(base.parent/'v32-settings.png'));page.keyboard.press('Escape')
 page.locator('[data-module=today]').click();assert page.locator('.v2-bubble').count()==5
 print('PASS legacy plan and course editor')
 page.locator('[data-v2=focus]').first.click();assert page.locator('#focusTime').is_visible();page.locator('#fPause').click();assert page.locator('#fResume').is_visible();page.locator('#fResume').click();page.once('dialog',lambda d:d.accept());page.locator('#fGiveUp').click();assert page.locator('#btnFocusStart').is_visible()
 print('PASS timer start/pause/resume/abandon')
 page.evaluate("window.scrollTo(0,0)");page.wait_for_timeout(350)
 page.wait_for_timeout(2400);page.screenshot(path=str(base.parent/'v32-today.png'),full_page=False)
 page.set_viewport_size({'width':390,'height':844});page.wait_for_timeout(150);print('width',page.evaluate('({body:document.documentElement.scrollWidth,viewport:innerWidth})'));assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+2')
 print('PASS 390px narrow viewport')
 assert not errors,errors
 print('PASS no uncaught JS errors')
 # A v5 backup contains no new session/profile fields. Preserve its tasks, not the old ledger.
 day=page.evaluate("new Date().toLocaleDateString('sv-SE')")
 old={'version':5,'tasks':[{'id':'legacy-1','kind':'daily','title':'旧版复习','subject':'数学','need':30,'cycleDays':0,'status':'todo','priority':'P1','createdDate':day,'plannedDate':day,'pins':[{'date':day,'start':'09:00','end':'09:30','done':False}],'doneDates':[],'logs':[],'skipDates':[]}],'classes':[],'vacations':[],'makeups':[]}
 page.once('dialog',lambda d:d.accept());page.locator('#fileInput').set_input_files({'name':'legacy.json','mimeType':'application/json','buffer':json.dumps(old,ensure_ascii=False).encode()});page.wait_for_timeout(250)
 saved=json.loads(page.evaluate('localStorage.getItem("study-planner-test-v1")'));assert any(t['id']=='legacy-1' for t in saved['tasks']);assert saved['sessions']==[]
 print('PASS v5 backup import and ledger separation')
 assert not errors,errors
 print('Saved tasks:',len(json.loads(page.evaluate('localStorage.getItem("study-planner-test-v1")'))['tasks']))
 b.close()
