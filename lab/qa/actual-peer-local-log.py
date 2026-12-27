import subprocess,re
from playwright.sync_api import sync_playwright
server=subprocess.Popen(['node','qa/actual-peer-local.mjs'],stdout=subprocess.PIPE,text=True)
try:
 url=server.stdout.readline().strip()
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/tmp/chromium',headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-features=WebRtcHideLocalIpsWithMdns','--force-webrtc-ip-handling-policy=default'])
  a=b.new_context(viewport={'width':844,'height':390},has_touch=True,is_mobile=True).new_page()
  d=b.new_context(viewport={'width':1024,'height':768}).new_page()
  for i,page in enumerate((a,d)):
   page.add_init_script("""const Old=window.RTCPeerConnection;window.RTCPeerConnection=function(...args){const pc=new Old(...args);pc.addEventListener('icecandidate',e=>console.log('RTC candidate',e.candidate?.candidate||'END'));pc.addEventListener('icegatheringstatechange',()=>console.log('RTC gather',pc.iceGatheringState));pc.addEventListener('iceconnectionstatechange',()=>console.log('RTC ice',pc.iceConnectionState));return pc};Object.setPrototypeOf(window.RTCPeerConnection,Old);window.RTCPeerConnection.prototype=Old.prototype;""")
   page.on('console',lambda m,i=i:print(i,m.type,m.text[:200],flush=True) if m.type in ('error','warning') or m.text.startswith('RTC') else None)
   page.on('pageerror',lambda e,i=i:print(i,'ERROR',e,flush=True))
   page.on('websocket',lambda ws,i=i:print(i,'WS',ws.url,flush=True))
  a.goto(url);a.locator('#family').click();a.locator('#createFamily').click()
  a.wait_for_selector('#familyPanel.joined',timeout=35000)
  code=a.locator('#familyCode').inner_text();print('Host room',code,flush=True)
  d.goto(url);d.locator('#family').click();d.locator('#roomCode').fill(code);d.locator('#joinFamily').click()
  d.wait_for_selector('#familyPanel.joined',timeout=18000)
  a.wait_for_function("document.getElementById('familyTitle').textContent.includes('2 人')")
  d.wait_for_function("document.getElementById('familyTitle').textContent.includes('2 人')")
  print('PASS: actual PeerJS + real RTC data channel, test signaling relay',flush=True)
  b.close()
finally:
 server.terminate();server.wait(timeout=8)
