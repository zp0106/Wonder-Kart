"""Run with --duel for two human seats. Add --rtc for local signaling + real data channels."""
import os, shutil, subprocess, sys, time, re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

forest='--forest' in sys.argv
duel=forest or '--duel' in sys.argv
rtc='--rtc' in sys.argv

# Observe both locally-created and remotely negotiated native channels.
# No address, identifier, or message contents are reported.
monitor="""
{
  const channels=new Set(), pcs=[]
  let messages=0, candidates=0, gathered=false
  function record(c) {
    if(channels.has(c)) return
    // PeerJS also probes browser support using a disconnected test channel.
    // Only a remotely negotiated channel can ever count toward this check.
    if(c.readyState==='open') channels.add(c)
    else c.addEventListener('open',()=>channels.add(c),{once:true})
    c.addEventListener('message',()=>messages++)
  }
  window.rtcSummary=()=>({
    channels:channels.size,candidates,gathered,
    connections:pcs.map(pc=>pc.connectionState),
    open:[...channels].filter(c=>c instanceof RTCDataChannel && c.readyState==='open').length,
    messages
  })
  window.RTCPeerConnection=new Proxy(RTCPeerConnection,{construct(Native,args) {
    const pc=new Native(...args)
    pcs.push(pc)
    pc.addEventListener('icecandidate',e=>{
      if(e.candidate) candidates++
      else gathered=true
    })
    pc.addEventListener('datachannel',e=>record(e.channel))
    const create=pc.createDataChannel.bind(pc)
    pc.createDataChannel=(...params)=>{
      const channel=create(...params)
      record(channel)
      return channel
    }
    return pc
  }})
}
"""

observe="""
() => {
  // Keep normal pickup physics and order. Only the injected test profile
  // controls randomness during race construction, leader gets a banana, challenger a rocket.
  const original=Math.random
  Math.random=()=>.01+original()*.01
  window.restoreRoll=()=>{Math.random=original}
  const banner=document.querySelector('#wkFeedback')
  window.cues=[]
  // The first boxes respawn after 2.5 s. Record the pair before waiting for
  // the remote browser. No test code writes inventory or simulation state.
  const scan=setInterval(()=>{
    const {race,track}=snapshot()
    if (race && ['banana','rocket'].every(id=>race.inventory.some(c=>c.slots[0]===id)) && race.boxes>=2) {
      window.pickup={elapsed:race.elapsed,track,boxes:race.boxes,attacker:race.inventory.findIndex(c=>c.slots[0]==="rocket")}
      clearInterval(scan)
    }
  },50)
  new MutationObserver(()=>{
    const r=window.snapshot().race
    if (r && !banner.hidden) cues.push([banner.dataset.type,r.elapsed,r.inventory.map(c=>[c.hit,c.hitType])])
  }).observe(banner,{attributes:true,attributeFilter:['data-type']})
}
"""

def aliases(a,d):
  host=a.locator('#familyName')
  host.fill('')
  host.press_sequentially('wasdcre nP')
  assert host.input_value()=='wasdcre nP'
  host.dispatch_event('keydown',{'key':'Enter','code':'Enter','isComposing':True})
  assert host.evaluate('e=>document.activeElement===e')
  host.fill('海 A-7！🏁')
  host.press('Enter')
  guest=d.locator('#familyName')
  guest.fill('  <b>海🐼</b>  ')
  guest.press('Enter')
  for panel in (a,d):
    expect(panel.locator('.roster .who b').nth(0)).to_contain_text('海 A-7！🏁')
    expect(panel.locator('.roster .who b').nth(1)).to_contain_text('<b>海🐼</b>')
    assert not panel.locator('.roster .who b b').count()
  print('PASS driving hotkeys, composing Enter, mixed nickname and literal markup on both seats',flush=True)

def combat(a,d):
  for frame in (a,d):
    frame.evaluate('restoreRoll()')
    frame.wait_for_function("window.pickup?.track==='harbor'",polling=50)
    print('PASS live pickups',frame.evaluate('pickup'),flush=True)
  attacker=a.evaluate('pickup.attacker')
  assert attacker==d.evaluate('pickup.attacker')
  if attacker==0:a.locator('#useItem').tap()
  else:d.locator('#useItem').press('e')
  for frame in (a,d):
    frame.wait_for_function("cues.some(c=>c[2][%d][0]>0 && c[2][%d][1]==='rocket')"%(1-attacker,1-attacker),polling=50)
    frame.wait_for_function("snapshot().race.inventory.every(c=>!c.hit)")
    cues=frame.evaluate('cues')
    own=frame.evaluate('snapshot().race.self')
    assert ('landed' if own==attacker else 'hit') in [c[0] for c in cues],cues
    print('PASS seat',own,'rank pickup, rocket hit synced and recovered',cues,flush=True)

server=subprocess.Popen(['node','qa/actual-peer-local.mjs' if rtc else 'qa/peer-fixture.mjs'],stdout=subprocess.PIPE,text=True)
if not duel:
 art=Path('../evidence');art.mkdir(exist_ok=True)
if not rtc:shim=Path('qa/peer-fixture.js').read_text()
try:
 url=server.stdout.readline().strip()
 with sync_playwright() as p:
  flags=['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--disable-background-networking']
  b=p.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'),headless=True,args=flags+['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  a=b.new_context(device_scale_factor=.36,viewport={'width':844,'height':390},has_touch=True,is_mobile=True).new_page()
  d=b.new_context(device_scale_factor=.36,viewport={'width':1024,'height':768}).new_page()
  errors=[];sockets=[0,0]
  ws_url=url.replace('http:', 'ws:')
  def count(ws,i):
   if duel:
    ws.on('framesent',lambda raw:print('close at',i,round(time.monotonic(),2),raw.split('game-close')[-1][:64],flush=True) if 'game-close' in str(raw) else None)
   if not ws.url.startswith(ws_url):errors.append('Unexpected external socket')
   else:sockets[i]+=1
  def local(route):
   if route.request.url.startswith(url):route.continue_()
   else:
    errors.append('Unexpected external request')
    route.abort()
  for i,page in enumerate((a,d)):
   # Allow two software-rendered pages to service network deadlines.
   if "--logic" in sys.argv:page.add_init_script("""for(const method of ["drawArrays","drawArraysInstanced","drawElements","drawElementsInstanced","clear"])WebGL2RenderingContext.prototype[method]=function(){}""")
   if duel:page.add_init_script("window.__WK_TEST__=read=>window.snapshot=read")
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.route('**/*',local)
   page.on('websocket',lambda ws,i=i:count(ws,i))
   if rtc:page.add_init_script(monitor)
   else:page.route('**/family-peer.js*',lambda route:route.fulfill(status=200,content_type='application/javascript',body=shim))
  a.goto(url);a.locator('#family').click();a.wait_for_url('**/family-connect.html*')
  a.get_by_text('配对服务可连接').wait_for();a.locator('#create').click()
  a.get_by_text('房间已创建').wait_for()
  code=a.locator('#room').inner_text()
  assert re.fullmatch(r'\d{6}',code)
  assert a.locator('#raceFrame').count()==0
  print('PASS normal game entry navigates to lightweight gate and retains six-digit room',flush=True)
  d.goto(url+'family-connect.html?join='+code)
  try:
   if rtc:
    for page in (a,d):
     page.wait_for_function("rtcSummary().gathered || rtcSummary().open",timeout=25000)
    if all(page.evaluate("rtcSummary().gathered && !rtcSummary().candidates && !rtcSummary().open") for page in (a,d)):
     raise AssertionError('No ICE candidates on either peer. RTCDataChannel not verified.')
   for page in (a,d):page.wait_for_selector('#raceFrame',timeout=30000)
  except Exception:
   if not rtc:print("Fixture state",errors,[page.locator("#status").inner_text() for page in (a,d)])
   if rtc:
    for page in (a,d):print('Connection state',page.evaluate('rtcSummary()'),flush=True)
   raise
  A=a.frame_locator('#raceFrame');D=d.frame_locator('#raceFrame')
  for f in (A,D):f.locator('#familyPanel.joined').wait_for(timeout=30000)
  for f in (A,D):f.get_by_text('家庭房间 · 2 人').wait_for(timeout=30000)
  assert sockets==[2,2],sockets # exactly preflight + connection; never renegotiated by loaded game
  assert '双向延迟' in D.locator('#familyLink').inner_text()
  print('PASS verified channel handed to both game frames, no additional connection / room negotiation',
        '(local PeerJS signaling)' if rtc else '(fixture)',flush=True)
  if rtc:
   before=[page.evaluate('rtcSummary()') for page in (a,d)]
   assert all(x['open']==x['channels']==1 and x['messages']>0 for x in before),before
   print('PASS native RTCDataChannel open before start',before,flush=True)
  if duel:
   aliases(A,D)
   frames=[page.query_selector('#raceFrame').content_frame() for page in (a,d)]
  else:a.screenshot(path=str(art/'paired-phone-host.png'),timeout=30000)
  A.locator('#familyTrack').select_option('forest' if forest else 'harbor' if duel else 'grass')
  A.locator('#familyKind').select_option('team')
  expect(D.locator('#familyTrack')).to_have_value('forest' if forest else 'harbor' if duel else 'grass')
  A.locator('#familyReady').click();D.locator('#familyReady').click()
  if duel and not forest:
   for frame in frames:frame.evaluate(observe)
  A.locator('#familyStart').click()
  try:
   for f in (A,D):f.locator('#raceHud').wait_for(state='visible',timeout=30000)
  except Exception:
   print('page errors',errors)
   if duel:
    for frame in frames:print('detached' if frame.is_detached() else frame.evaluate("[document.querySelector('#bootError textarea')?.value,window.snapshot?.().race?.phase]"))
   raise
  print('PASS both players start a race using already established bridge',flush=True)
  if forest:
   for frame in frames:
    frame.wait_for_function("snapshot().track==='forest' && snapshot().race.elapsed>6 && snapshot().s>150",timeout=35000)
   stats=[frame.evaluate("[snapshot().race.elapsed,snapshot().race.rows]") for frame in frames]
   assert abs(stats[0][0]-stats[1][0])<1,stats
   print('PASS forest team both players past first fork',stats,flush=True)
  elif duel:
   try:combat(*frames)
   except Exception:
    for frame in frames:
     print('Duel diagnostic',frame.evaluate("() => [cues,snapshot().race?.inventory,snapshot().race?.elapsed]"),flush=True)
    raise
  else:
   start=time.monotonic()
   while time.monotonic()-start<180:
    if A.locator('#results').evaluate('(e)=>e.open') and D.locator('#results').evaluate('(e)=>e.open'):break
    print('laps',A.locator('#lap').inner_text(),D.locator('#lap').inner_text(),flush=True);time.sleep(10)
   else:raise AssertionError('race did not finish')
   for f in (A,D):f.locator('#standings li').nth(1).wait_for()
   ar=A.locator('#standings').inner_text();dr=D.locator('#standings').inner_text();assert ar==dr,(ar,dr)
   print('PASS identical standings',ar,flush=True)
  assert sockets==[2,2],sockets
  if rtc:
   after=[page.evaluate('rtcSummary()') for page in (a,d)]
   assert all(x['open']==x['channels']==1 and x['messages']>y['messages'] for x,y in zip(after,before)),after
   print('PASS native RTCDataChannel remained open, exchanged race messages',after,flush=True)
  assert not errors,errors
  if not duel:a.screenshot(path=str(art/'paired-race-result.png'),timeout=30000)
  b.close()
finally:
 server.terminate();server.wait(timeout=8)
