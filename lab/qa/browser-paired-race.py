import subprocess,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright
server=subprocess.Popen(['node','qa/peer-fixture.mjs'],stdout=subprocess.PIPE,text=True)
art=Path('../evidence');art.mkdir(exist_ok=True)
shim=Path('qa/peer-fixture.js').read_text()
try:
 url=server.stdout.readline().strip()
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/tmp/chromium',headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  a=b.new_context(viewport={'width':844,'height':390},has_touch=True,is_mobile=True).new_page()
  d=b.new_context(viewport={'width':1024,'height':768}).new_page()
  errors=[];requests=[[],[]];sockets=[0,0]
  for i,page in enumerate((a,d)):
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.on('request',lambda q,i=i:requests[i].append(q.url))
   page.on('websocket',lambda ws,i=i:sockets.__setitem__(i,sockets[i]+1) if 'qa-peer' in ws.url else None)
   page.route('**/family-peer.js*',lambda route:route.fulfill(status=200,content_type='application/javascript',body=shim))
  a.goto(url);a.locator('#family').click();a.wait_for_url('**/family-connect.html*')
  a.get_by_text('配对服务可连接').wait_for();a.locator('#create').click()
  a.get_by_text('房间已创建').wait_for()
  code=a.locator('#room').inner_text()
  assert re.fullmatch(r'\d{6}',code)
  assert a.locator('#raceFrame').count()==0
  print('PASS normal game entry navigates to lightweight gate and retains six-digit room',flush=True)
  d.goto(url+'family-connect.html?join='+code)
  for page in (a,d):page.wait_for_selector('#raceFrame',timeout=30000)
  A=a.frame_locator('#raceFrame');D=d.frame_locator('#raceFrame')
  for f in (A,D):f.locator('#familyPanel.joined').wait_for(timeout=30000)
  for f in (A,D):f.get_by_text('家庭房间 · 2 人').wait_for(timeout=30000)
  assert sockets==[2,2],sockets # exactly preflight + connection; never renegotiated by loaded game
  assert '双向延迟' in D.locator('#familyLink').inner_text()
  print('PASS verified channel handed to both game frames, no additional connection / room negotiation (fixture)',flush=True)
  a.screenshot(path=str(art/'paired-phone-host.png'),timeout=30000)
  A.locator('#familyTrack').select_option('grass')
  A.locator('#familyKind').select_option('team')
  D.locator('#familyTrack').wait_for()
  A.locator('#familyReady').click();D.locator('#familyReady').click()
  A.locator('#familyStart').click()
  for f in (A,D):f.locator('#raceHud').wait_for(state='visible',timeout=30000)
  print('PASS both players start a race using already established bridge',flush=True)
  start=time.monotonic()
  while time.monotonic()-start<180:
   if A.locator('#results').evaluate('(e)=>e.open') and D.locator('#results').evaluate('(e)=>e.open'):break
   print('laps',A.locator('#lap').inner_text(),D.locator('#lap').inner_text(),flush=True);time.sleep(10)
  else:raise AssertionError('race did not finish')
  for f in (A,D):f.locator('#standings li').nth(1).wait_for()
  ar=A.locator('#standings').inner_text();dr=D.locator('#standings').inner_text();assert ar==dr,(ar,dr)
  print('PASS identical standings',ar,flush=True)
  assert sockets==[2,2],sockets
  assert not errors,errors
  a.screenshot(path=str(art/'paired-race-result.png'),timeout=30000)
  b.close()
finally:
 server.terminate();server.wait(timeout=8)
