"""Two independent Chromium storage contexts, real room server, no simulation writes.
Run after building and starting the Node server without WK_PASS on loopback:
  python3 -Bu family_test.py http://127.0.0.1:3000 --track bay --kind team --full --reconnect
For a separate server, build with WK_FAMILY_URL=ws://127.0.0.1:5193/family,
start net/server.mjs with PORT=5193 WK_ORIGIN=http://127.0.0.1:5192 and
serve dist on 5192. Append --independent --handover to the full local run.
Use --hosted only for the original V0.0.5 backup site.
The gate credential is read from stdin, never from argv or an environment variable.
"""
import argparse
from datetime import datetime, timezone
import os
import re
import shutil
import sys
from time import monotonic
from playwright.sync_api import sync_playwright
from drive_test import PROBE

FAMILY='https://wonder-kart-family-r1.stripedoasis.chatgpt.site'
# Retain only a reference to the browser socket. No tokens or frames are recorded.
SOCKET="""
let newest, sockets=0
window.WebSocket=class extends WebSocket {
  constructor(...args) {
    super(...args)
    if(new URL(this.url).pathname==='/family') {
      newest=this;sockets++
    }
  }
}
window.socketOrigin=()=>new URL(newest.url).origin
window.familyConnections=()=>sockets
window.dropConnection=()=>newest.close(4001)
"""
phase='setup'


def stage(label):
    global phase
    phase=label
    print('CHECK',label,flush=True)


def until(page, predicate, *, arg=None, timeout=30000):
    # Playwright wait_for_function uses eval, prohibited by the family site's CSP.
    # Read the page directly without weakening the policy or changing game state.
    deadline=monotonic()+timeout/1000
    while not page.evaluate(predicate,arg):
        if monotonic()>=deadline:
            raise TimeoutError('condition not observed')
        page.wait_for_timeout(90)


def wait(page, condition, timeout=30000):
    until(page,'()=>{const r=window.snapshot?.().race;return '+condition+'}',timeout=timeout)


def race(page):
    return page.evaluate('snapshot().race')


def enter(page, name, origin, secret):
    page.set_default_timeout(30000)
    page.add_init_script(PROBE+SOCKET)
    response=page.goto(origin+'/')
    assert response.status==200 and page.url==origin+'/'
    if secret:
        form=page.locator('form')
        assert form.evaluate('e=>e.action')==FAMILY+'/enter'
        page.locator('input[name=pass]').fill(secret)
        with page.expect_response(FAMILY+'/enter') as post:
            page.locator('form button').click()
        assert post.value.status==303
    page.locator('#family').click()
    assert page.url==origin+'/'
    page.locator('#familyName').fill(name)
    page.locator('#familyMode').select_option('child')


def ready(host,guest):
    for page in [guest,host]:
        panel=page.locator('#familyPanel')
        panel.wait_for(state='visible')
        until(page,"document.querySelectorAll('#familyPanel .roster li:not(.off)').length===2")
        button=page.locator('#familyReady')
        if button.get_attribute('aria-pressed')!='true':
            button.click()
    host.locator('#familyStart').click()
    for i,page in enumerate([host,guest]):
        page.locator('#raceHud').wait_for(state='visible')
        wait(page,f'r && r.self==={i}')


def compare(host,guest,label):
    # Capture adjacent observations. Compare simulated time and distance skew, not RTT.
    a,b=race(host),race(guest)
    dt=abs(a['elapsed']-b['elapsed'])
    ds=max(abs(x[0]-y[0]) for x,y in zip(a['rows'],b['rows']))
    print('state',label,'game clock skew (s)',round(dt,3),'max distance skew (m)',round(ds,2))
    print('guest control echo age (ms, includes sampling and rendering)',guest.evaluate('snapshot().delay'))
    assert dt<3 and ds<8+55*dt


def exercise(host,guest,args):
    if args.full:
        stage('independent guest customization')
        guest.locator('#familyGarage').tap()
        for key,value in [('character',1),('body',2),('color',4)]:
            guest.locator(f'[data-{key}="{value}"]').tap()
        guest.locator('#garageDone').tap()
        guest.locator('#familyPanel').wait_for(state='visible')
    stage('create and join with distinct seats')
    host.locator('#createFamily').click()
    until(host,r"/^\d{6}$/.test(document.querySelector('#familyCode').textContent.trim())")
    code=host.locator('#familyCode').inner_text().strip()
    guest.locator('#roomCode').fill(code)
    guest.locator('#joinFamily').tap()
    guest.locator('#familyCode').wait_for(state='visible')
    assert guest.locator('#familyCode').inner_text().strip()==code
    until(host,"document.querySelectorAll('#familyPanel .roster li').length===2")
    assert host.locator('#familyStart').is_disabled()
    if args.full:
        # The guest's paint and profile must reach both room views.
        for page in [host,guest]:
            until(page,"""()=>{
              const dots=document.querySelectorAll('#familyPanel .roster .who i')
              const names=document.querySelectorAll('#familyPanel .roster .who b')
              return dots.length===2 && dots[0].style.background!==dots[1].style.background &&
                names[0].textContent.startsWith('A') && names[1].textContent.startsWith('B')
            }""")
        print('PASS two distinct profiles and paints reached both lobbies')
    stage('configure and ready both players')
    for key,value in [('Track',args.track),('Kind',args.kind),('AI',str(args.ai))]:
        control=host.locator('#family'+key)
        if control.input_value()!=value:
            control.select_option(value)
        until(guest,"([key,val])=>document.querySelector('#family'+key).value===val",arg=[key,value])
        assert guest.locator('#family'+key).is_disabled()
    ready(host,guest)
    assert all(page.evaluate('familyConnections()>=1') for page in [host,guest])
    for page in [host,guest]:
        r=race(page)
        assert len(r['rows'])==2+args.ai and r['kind']==args.kind
        assert page.evaluate('snapshot().track')==args.track
        if args.full:
            assert r['looks'][1]=={'character':1,'body':2,'color':4,'skin':0,'outfit':0}
        if args.kind=='team':
            teams=[s['team'] for s in r['inventory']]
            assert teams.count('red')==teams.count('blue')==1+args.ai//2
    if args.independent:
        ws_origins=[p.evaluate('socketOrigin()') for p in [host,guest]]
        assert ws_origins[0]==ws_origins[1]
        assert ws_origins[0].replace('ws:','http:')!=host.evaluate('location.origin')
        print('PASS game served separately from WebSocket room service',ws_origins[0])
    print('PASS',args.track,args.kind,2+args.ai,'cars, manager and guest in independent browser contexts')
    stage('guest brake travels to host, release and both cars advance')
    # A touch held through acceleration keeps only the guest stationary.
    wait(guest,"r && (r.phase==='countdown' || r.phase==='racing')")
    b=guest.locator('[data-act=brake]').bounding_box()
    cdp=guest.context.new_cdp_session(guest)
    points=[{'x':b['x']+b['width']/2,'y':b['y']+b['height']/2,'id':1}]
    cdp.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=points))
    wait(guest,'snapshot().brake')
    wait(host,"r.phase==='racing'")
    # With three cars the host starts directly BEHIND the braking guest.
    # Do not require overtaking a stationary kart in the same lane.
    if not args.ai:
        wait(host,'r.rows[0][0]-r.rows[1][0]>10')
    else:
        start=race(host)
        wait(host,f"r.elapsed>{start['elapsed']+.45}")
        assert race(host)['rows'][1][0]-start['rows'][1][0]<3
        print('PASS guest brake held, controlled position verified on other screen')
    cdp.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
    wait(guest,'!snapshot().brake')
    for page in [host,guest]:
        wait(page,'r.rows[0][0]>15 && r.rows[1][0]>10',60000)
    compare(host,guest,'both moving')
    if args.kind!='pure':
        stage('guest naturally picks up an item and uses it via touch')
        wait(guest,'r.inventory[1].slots.some(Boolean)',90000)
        current=race(guest)['inventory'][1]
        selected=current['selected']
        assert current['slots'][selected]
        print('received',current['slots'][selected])
        wait(host,f'r.inventory[1].slots[{selected}]')
        if args.full:
            for slot in [1-selected,selected]:
                guest.locator('#swapItem').tap()
                for page in [host,guest]:
                    wait(page,f'r.inventory[1].selected==={slot}')
            print('PASS guest slot changes confirmed on both screens')
        guest.locator('#useItem').tap()
        for page in [host,guest]:
            wait(page,f'!r.inventory[1].slots[{selected}]')
        print('PASS authoritative guest inventory consumption')
    if args.reconnect:
        stage('guest transport interruption and same-seat rejoin')
        before=race(guest)
        connections=guest.evaluate('familyConnections()')
        started=monotonic()
        guest.evaluate('dropConnection()')
        until(guest,'(n)=>familyConnections()>n',arg=connections,timeout=25000)
        wait(guest,f"r && r.self===1 && r.elapsed>{before['elapsed']+.35}",25000)
        compare(host,guest,'after guest rejoin')
        print('PASS seat recovered in',round(monotonic()-started,2),'s after deliberate socket close')
    if not args.full:
        return
    stage('three laps, shared standings and finish times')
    for lap in range(1,4):
        for page in [host,guest]:
            wait(page,f'r.rows[0][1]>={lap} && r.rows[1][1]>={lap}',180000)
        print('both player seats completed lap',lap)
    for page in [host,guest]:
        page.locator('#results').wait_for(state='visible',timeout=150000)
        assert page.locator('#standings li').count()==2+args.ai
        wait(page,"r.phase==='done'",150000)
        until(page,"!document.querySelector('#standings').innerText.includes('还差')",timeout=8000)
    a,b=race(host),race(guest)
    assert a['winner'] is not None and a['winner']==b['winner']
    for x,y in zip(a['rows'],b['rows']):
        assert x[1]==y[1]==3 and abs(x[2]-y[2])<.005
    text=lambda p:p.locator('#standings li').all_text_contents()
    assert text(host)==text(guest)
    print('PASS identical standings and clocks, winner seat',a['winner'],
          'times (s)',[round(row[2],3) for row in a['rows']])
    stage('host requests another round, guest follows')
    host.locator('#retry').click()
    ready(host,guest)
    for page in [host,guest]:
        r=race(page)
        assert r['winner'] is None and r['rows'][0][1]==r['rows'][1][1]==0
    print('PASS rematch, cleared winner and lap count')
    if args.handover:
        stage('manager leaves during race; remaining browser inherits room controls')
        wait(guest,"r.phase==='racing' && r.elapsed>.3")
        assert guest.locator('#restart').get_attribute('hidden') is not None
        host.locator('#pause').click()
        host.locator('#home').click()
        host.locator('#family').wait_for(state='visible')
        until(guest,"!document.querySelector('#restart').hidden")
        before=race(guest)
        wait(guest,f"r && r.self===1 && r.elapsed>{before['elapsed']+.5}")
        assert race(guest)['rows'][0][2] is None
        guest.locator('#pause').tap()
        guest.locator('#restart').tap()
        guest.locator('#familyStart').wait_for(state='visible')
        until(guest,"document.querySelectorAll('#familyPanel .roster li').length===1")
        assert guest.locator('#familyCode').inner_text().strip()==code
        assert guest.locator('#familyTrack').is_enabled()
        guest.locator('#familyLeave').tap()
        print('PASS manager left without stopping race, former guest advanced then returned to same room as manager')


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base',nargs='?')
    parser.add_argument('--hosted',action='store_true')
    parser.add_argument('--independent',action='store_true')
    parser.add_argument('--handover',action='store_true')
    parser.add_argument('--track',choices=['grass','bay','ranch','harbor'],default='bay')
    parser.add_argument('--kind',choices=['pure','solo','team'],default='team')
    parser.add_argument('--ai',type=int,choices=range(7),default=0)
    parser.add_argument('--full',action='store_true')
    parser.add_argument('--reconnect',action='store_true')
    args=parser.parse_args()
    if args.handover and not args.full:
        parser.error('Manager transfer is checked in the rematch after --full')
    if args.hosted and (args.independent or args.handover or args.track=='ranch'):
        parser.error('The V0.0.5 backup does not support these checks')
    if args.kind=='team' and args.ai%2:
        parser.error('Team mode requires even AI count with two humans')
    if args.hosted:
        if args.base:
            parser.error('Do not provide a base URL with --hosted')
        secret=sys.stdin.readline().strip()
        assert len(secret)>=12
        origin=FAMILY
    else:
        origin=(args.base or 'http://127.0.0.1:3000').rstrip('/')
        if not re.fullmatch(r'http://127\.0\.0\.1:[0-9]{1,5}',origin):
            parser.error('Only a local 127.0.0.1 Node server is allowed')
        secret=None
    errors=[]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'),
            args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        print(datetime.now(timezone.utc).isoformat(),'Chromium',browser.version,'SwiftShader',origin)
        print('Same cloud host, two browser contexts, desktop 720x396 and simulated touch 680x336')
        pages=[]
        for mobile,size,name in [(False,(720,396),'A'),(True,(680,336),'B')]:
            stage('open '+('guest' if mobile else 'host'))
            page=browser.new_context(is_mobile=mobile,has_touch=mobile,
                      viewport=dict(width=size[0],height=size[1])).new_page()
            page.on('pageerror',lambda e:errors.append(type(e).__name__))
            enter(page,name,origin,secret)
            pages.append(page)
        exercise(*pages,args)
        assert not errors
        browser.close()
        print('PASS no browser exceptions; not a physical-device or geographic test')


if __name__=='__main__':
    try:
        main()
    except Exception as exc:
        # Playwright diagnostic traces can contain the room code, gate value or lease.
        trace=exc.__traceback__
        while trace.tb_next and trace.tb_next.tb_frame.f_code.co_filename==__file__:
            trace=trace.tb_next
        print('FAIL',phase,type(exc).__name__,'line',trace.tb_lineno)
        sys.exit(1)
