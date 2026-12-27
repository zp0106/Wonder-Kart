import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
server=subprocess.Popen(['node','qa/peer-fixture.mjs'],stdout=subprocess.PIPE,text=True)
shim=Path('qa/peer-fixture.js').read_text().replace("send(data){if(this.open)","send(data){if(data?.kind==='pong')return;if(this.open)")
try:
 url=server.stdout.readline().strip()
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/tmp/chromium',headless=True,args=['--no-sandbox'])
  a=b.new_context(viewport={'width':844,'height':390}).new_page();d=b.new_context().new_page()
  for page in (a,d):page.route('**/family-peer.js*',lambda route:route.fulfill(status=200,content_type='application/javascript',body=shim))
  a.goto(url+'family-connect.html');a.get_by_text('配对服务可连接').wait_for()
  a.locator('#create').click();a.get_by_text('房间已创建').wait_for()
  code=a.locator('#room').inner_text();d.goto(url+'family-connect.html?join='+code)
  for page in (a,d):
   page.get_by_text('双向消息未验证（S3）').wait_for(timeout=40000)
   assert page.locator('#raceFrame').count()==0
  print('PASS gate does not load game if bidirectional proof fails; S3 remains visible')
  b.close()
finally:
 server.terminate();server.wait(timeout=8)
