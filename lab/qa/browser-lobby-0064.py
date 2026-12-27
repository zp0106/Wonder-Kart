import subprocess,os,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright
server=subprocess.Popen(['node','qa/peer-fixture.mjs'],stdout=subprocess.PIPE,text=True)
art=Path('../evidence');art.mkdir(exist_ok=True)
shim=Path('qa/peer-fixture.js').read_text()
vendor=next(p.name for p in Path('dist').glob('wk-*.js') if 'window.peerjs=' in p.read_text())
try:
 url=server.stdout.readline().strip()
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/tmp/chromium',headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  ca=b.new_context(viewport={'width':844,'height':390},has_touch=True,is_mobile=True)
  cb=b.new_context(viewport={'width':1024,'height':768},has_touch=True,is_mobile=True)
  a=ca.new_page();d=cb.new_page();errors=[]
  for page in (a,d):
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.route('**/'+vendor,lambda route:route.fulfill(status=200,content_type='application/javascript',body=shim))
  a.goto(url);a.locator('#family').click();a.locator('#createFamily').click()
  a.wait_for_selector('#familyPanel.joined',timeout=25000)
  code=a.locator('#familyCode').inner_text()
  assert re.fullmatch(r'\d{6}',code)
  a.screenshot(path=str(art/'phone-host.png'),timeout=30000)
  d.goto(url+'?join='+code);d.wait_for_selector('#familyPanel.joined',timeout=25000)
  assert d.locator('#familyCode').inner_text()==code
  a.wait_for_function("document.getElementById('familyTitle').textContent.includes('2 人')")
  d.wait_for_function("document.getElementById('familyTitle').textContent.includes('2 人')")
  print('PASS phone-sized host, tablet-sized guest via invitation, two seats (transport fixture)',flush=True)
  status=d.locator('#familyLink').inner_text()
  print('guest status:',status,flush=True)
  assert '双向延迟' in status,status
  assert not errors,errors
  print('PASS final build lobby and measured round-trip feedback (fixture)',flush=True)
  b.close()
finally:
 server.terminate();server.wait(timeout=8)
