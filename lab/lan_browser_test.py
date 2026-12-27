"""Actual UI auto-host/QR-target auto-join and synchronized race in two isolated Chromium contexts.
Cloud test substitutes loopback for adapter discovery only. No physical LAN or Safari claim."""
import subprocess,os,time,json
from pathlib import Path
from playwright.sync_api import sync_playwright
host=subprocess.Popen(['node','--input-type=module','-e',"""import {startLanHost} from './net/lan-host.mjs'; const h=await startLanHost({port:0,bind:'127.0.0.1',interfaces:()=>({loopbackTest:[{family:'IPv4',internal:false,address:'127.0.0.1'}]})}); console.log(h.localUrl);"""],stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
art=Path('../evidence');art.mkdir(exist_ok=True)
try:
 url=host.stdout.readline().strip()
 assert url.startswith('http://127.0.0.1:')
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/tmp/chromium'),headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  ca=b.new_context(viewport={'width':960,'height':540}); cb=b.new_context(viewport={'width':844,'height':390},has_touch=True,is_mobile=True)
  a=ca.new_page();d=cb.new_page(); errors=[]
  for page in (a,d):page.on('pageerror',lambda err:errors.append(str(err)))
  a.goto(url+'?lanhost=1')
  a.wait_for_selector('#familyPanel.joined',timeout=35000)
  a.wait_for_function("document.querySelector('.lanRow img')?.naturalWidth>0",timeout=15000)
  code=a.locator('#familyCode').inner_text()
  invite=a.locator('.lanRow a').first.get_attribute('href')
  assert invite and invite.endswith('?join='+code)
  print('PASS PC automatically created room and generated QR invite',flush=True)
  a.screenshot(path=str(art/'host-qr.png'),timeout=30000)
  d.goto(invite)
  d.wait_for_selector('#familyPanel.joined',timeout=35000)
  assert d.locator('#familyCode').inner_text()==code
  a.wait_for_function("document.getElementById('familyTitle').textContent.includes('2 人')",timeout=15000)
  d.wait_for_function("document.getElementById('familyTitle').textContent.includes('2 人')")
  print('PASS phone-emulated guest joined automatically via QR target; both see two seats',flush=True)
  d.screenshot(path=str(art/'guest-joined.png'),timeout=30000)
  a.locator('#familyTrack').select_option('grass')
  a.locator('#familyKind').select_option('team')
  d.wait_for_function("document.getElementById('familyTrack').value==='grass' && document.getElementById('familyKind').value==='team'")
  a.locator('#familyReady').click();d.locator('#familyReady').click()
  a.wait_for_function("!document.getElementById('familyStart').disabled")
  a.locator('#familyStart').click()
  for page in (a,d):page.wait_for_selector('#raceHud',state='visible',timeout=30000)
  print('PASS two real human seats entered synchronized team race',flush=True)
  start=time.monotonic()
  while time.monotonic()-start<175:
   if a.locator('#results').evaluate('(e)=>e.open') and d.locator('#results').evaluate('(e)=>e.open'):break
   print('laps',a.locator('#lap').inner_text(),d.locator('#lap').inner_text(),flush=True)
   time.sleep(8)
  else:raise AssertionError('Did not reach both results')
  # Give server's final authoritative standings one frame to reach both browsers.
  a.wait_for_function("document.querySelectorAll('#standings li').length>=2")
  d.wait_for_function("document.querySelectorAll('#standings li').length>=2")
  ar=a.locator('#standings').inner_text();dr=d.locator('#standings').inner_text()
  print('host results',ar,'guest results',dr,sep='\n',flush=True)
  assert ar==dr,'Different authoritative standings'
  print('PASS both browsers completed and agree on standings',flush=True)
  a.screenshot(path=str(art/'race-result.png'),timeout=30000)
  assert not errors,errors
  b.close()
finally:
 host.terminate();host.wait(timeout=8)
