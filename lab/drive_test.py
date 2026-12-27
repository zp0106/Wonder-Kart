"""Chromium tests of the built game under /Wonder-Kart/. No room server or CDN.
Run after npm run build. Optional positional cases: touch desktop tablet stress loop race drift inventory team nitro. Set WK_SOAK=1 for a ten-minute loop.
Set CAPTURE to a directory for PNG evidence. Touch and safe areas are emulated.
"""
import argparse
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import math
import os
from pathlib import Path
import re
import shutil
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import sync_playwright

DIST = Path(__file__).resolve().parent / 'dist'
LANDSCAPE = 844, 390
PORTRAIT = 390, 844
# Registered before importing the game. No setters for the vehicle or the simulation clock.
PROBE = """
let registrations = 0
window.__WK_TEST__ = get => {
  registrations++
  window.snapshot = () => ({ ...get(), registrations })
}
"""
# Check for duplicate frame loops and listeners in the rotation case only.
COUNT = """
{
  const raf = window.requestAnimationFrame.bind(window)
  const cancel = window.cancelAnimationFrame.bind(window)
  const active = new Set()
  window.requestAnimationFrame = cb => {
    const id = raf(now => { active.delete(id); cb(now) })
    active.add(id)
    return id
  }
  window.cancelAnimationFrame = id => { active.delete(id); cancel(id) }
  const add = EventTarget.prototype.addEventListener
  let listeners = 0
  EventTarget.prototype.addEventListener = function(type, ...args) {
    if (['pointerdown','pointerup','keydown','keyup','resize','orientationchange'].includes(type))
      listeners++
    return add.call(this, type, ...args)
  }
  window.loopCheck = () => ({queued: active.size, listeners, registrations: snapshot().registrations})
}
"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def capture(page, label):
    if os.getenv('CAPTURE'):
        path = Path(os.environ['CAPTURE']) / (label + '.png')
        path.parent.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=path)


def state(page):
    return page.evaluate('window.snapshot()')


def wait(page, condition):
    page.wait_for_function('() => { if(!window.snapshot) return false; const k = window.snapshot(); return ' + condition + ' }')


def layout(page, viewport, touch=True, safe=(0, 0, 0, 0)):
    w, h = viewport
    # Confirm the drawing buffer and viewport change together, even when DPR is capped.
    page.wait_for_function("""([w,h]) => {
      const c = document.querySelector('canvas')
      return innerWidth === w && innerHeight === h && c.clientWidth === w && c.clientHeight === h
        && Math.abs(c.width/c.height - w/h) < .02
    }""", arg=[w, h])
    selectors = ['#pause', '#reset', '#meter']
    if touch:
        selectors += ['[data-act='+a+']' for a in ('left', 'right', 'drive', 'brake', 'reverse', 'drift')]
    if page.locator('#fullscreen').is_visible():
        selectors.append('#fullscreen')
    boxes = page.evaluate("""selectors => selectors.map(selector => {
      const e = document.querySelector(selector)
      const {x,y,right,bottom,width,height} = e.getBoundingClientRect()
      return [selector,x,y,right,bottom,e.contains(document.elementFromPoint(x+width/2,y+height/2))]
    })""", selectors)
    left, top, right, bottom = safe
    for name, x, y, end, base, hit in boxes:
        assert hit and x >= left-1 and y >= top-1 and end <= w-right+1 and base <= h-bottom+1, boxes
        if touch and name.startswith('['):
            assert min(end-x, base-y) >= 40, (name, boxes)
            if w > h:
                assert ((x+end)/2 < w/2) == (name in ('[data-act=left]', '[data-act=right]')), boxes
    print('PASS canvas aspect and control hits', w, h, 'insets LTRB', safe)


def start(page):
    page.locator('#start').click()
    page.wait_for_function("typeof snapshot === 'function' && !snapshot().paused")
    page.wait_for_function("document.querySelector('#fps').textContent.match(/[0-9]/)")
    assert page.evaluate("!!document.querySelector('canvas').getContext('webgl2')")


def restart(page):
    page.locator('#pause').click()
    page.locator('#restart').click()
    wait(page, '!k.paused && Math.hypot(k.x,k.z)<.5 && Math.abs(k.speed)<.2')


def touch_case(page):
    cdp = page.context.new_cdp_session(page)

    def fingers(kind, *actions):
        points = []
        for i, action in enumerate(actions):
            b = page.locator('[data-act='+action+']').bounding_box()
            points.append(dict(id=i, x=b['x']+b['width']/2, y=b['y']+b['height']/2))
        cdp.send('Input.dispatchTouchEvent', dict(type='touch'+kind, touchPoints=points))

    def brake():
        fingers('Start', 'brake')
        wait(page, 'k.brake && Math.abs(k.speed)<.1')
        fingers('End')

    idle = '!k.drive && !k.brake && !k.reverse && !k.steer'
    capture(page, 'menu-landscape')
    start(page)
    layout(page, LANDSCAPE)
    capture(page, 'phone-landscape')
    for direction, sign in [('left', 1), ('right', -1)]:
        fingers('Start', 'drive')
        fingers('Start', 'drive', direction)
        wait(page, f'k.drive && k.steer==={sign} && k.speed>3 && k.offset*{sign}<-.25')
        print('PASS dual touch throttle with', direction, 'lateral m', round(state(page)['offset'], 2))
        fingers('End')
        brake()
        fingers('Start', 'reverse')
        wait(page, 'k.reverse && k.speed < -1')
        fingers('End')
        brake()
        page.locator('#reset').tap()
        wait(page, 'Math.abs(k.speed)<.1 && Math.abs(k.offset)<.1')
    print('PASS brake, dedicated reverse, stop, manual recovery')
    for event in ['blur', 'pagehide', 'touchcancel']:
        fingers('Start', 'drive')
        wait(page, 'k.drive')
        if event == 'touchcancel':
            fingers('Cancel')
        else:
            page.evaluate('e => window.dispatchEvent(new Event(e))', event)
            fingers('End')
        wait(page, idle)
    restart(page)
    fingers('Start', 'drive')
    wait(page, 'k.s>7 && k.s<30 && k.speed>4')
    loops = page.evaluate('loopCheck()')
    assert loops['queued'] == loops['registrations'] == 1, loops
    print('PASS interruption releases, initial counters', loops)
    for i, viewport in enumerate([PORTRAIT, LANDSCAPE] * 3):
        if i:
            # Steering input during rotation must also be released at zero speed.
            fingers('Start', 'right')
            wait(page, 'k.steer < 0')
        before = state(page)
        w, h = viewport
        page.set_viewport_size(dict(width=w, height=h))
        wait(page, idle)
        fingers('End')
        layout(page, viewport)
        after = state(page)
        shift = math.hypot(after['x']-before['x'], after['z']-before['z'])
        assert after['s'] >= 6 and not after['paused'], after
        if i == 0:
            assert after['speed'] > 0, after
            brake()
            capture(page, 'phone-portrait')
        else:
            assert shift < .3, (before, after)
        check = page.evaluate('loopCheck()')
        assert check == loops, (loops, check)
        print('PASS rotation', i+1, 's before/after', round(before['s'],2), round(after['s'],2),
              'speed after m/s', round(after['speed'],2), check)
    safe = [44, 0, 44, 21]
    page.evaluate("""insets => ['left','top','right','bottom'].forEach((key,i) =>
        document.documentElement.style.setProperty('--inset-'+key,insets[i]+'px'))""", safe)
    layout(page, LANDSCAPE, safe=safe)
    fingers('Start', 'drive')
    wait(page, 'k.speed>3')
    fingers('End')
    print('PASS driving after rotation with simulated safe insets')


def desktop_case(page):
    page.locator('#settings').click()
    slider = page.locator('#volume')
    slider.press('Home')
    slider.press('ArrowRight')
    assert 0 < float(slider.input_value()) < 100
    mute = page.locator('#mute')
    initial = mute.is_checked()
    mute.click()
    assert mute.is_checked() != initial
    mute.click()
    slider.press('End')
    page.locator('#closeSettings').click()
    print('PASS volume and mute controls')
    start(page)
    layout(page, (1280,720), False)
    capture(page, 'desktop')
    if page.locator('#fullscreen').is_visible() and page.evaluate('!!document.fullscreenEnabled'):
        page.locator('#fullscreen').click()
        page.wait_for_function('!!document.fullscreenElement')
        page.locator('#fullscreen').click()
        page.wait_for_function('!document.fullscreenElement')
        print('PASS Chromium fullscreen enter and exit')
    else:
        print('SKIP fullscreen unavailable')
    keys = page.keyboard
    for key, check in [('a','k.steer>0'), ('d','k.steer<0'), ('ArrowLeft','k.steer>0'),
                       ('ArrowRight','k.steer<0'), ('s','k.brake'), ('Space','k.brake')]:
        keys.down(key)
        wait(page, check)
        keys.up(key)
    page.locator('#meter').click()
    page.locator('#dismiss').click()
    page.locator('#meter').focus()
    keys.down('Space')
    assert state(page)['brake'] and not state(page)['paused'], 'Space reopened the performance panel'
    keys.up('Space')
    wait(page, '!k.brake && !k.paused')
    print('PASS keyboard braking with focus returned to speedometer')
    keys.down('ShiftLeft')
    keys.down('ShiftRight')
    keys.up('ShiftLeft')
    wait(page,'k.drift')
    keys.up('ShiftRight')
    wait(page,'!k.drift')
    print('PASS independent Shift keys')
    keys.down('a')
    keys.down('d')
    wait(page, '!k.steer')
    page.evaluate("window.dispatchEvent(new Event('blur'))")
    keys.up('a')
    wait(page, '!k.steer')
    keys.up('d')
    keys.down('w')
    wait(page, 'k.speed>5 && k.s>4')
    keys.up('w')
    keys.press('Escape')
    wait(page, 'k.paused')
    paused = state(page)
    page.wait_for_timeout(500)
    assert state(page) == paused
    page.locator('#resume').click()
    wait(page, '!k.paused && k.s > ' + str(paused['s']))
    keys.down('ArrowDown')
    wait(page, 'k.brake && Math.abs(k.speed)<.1')
    keys.up('ArrowDown')
    keys.down('x')
    wait(page, 'k.speed < -1')
    keys.up('x')
    keys.press('r')
    wait(page, 'Math.abs(k.speed)<.1')
    keys.down('ArrowUp')
    wait(page, 'k.speed>2')
    keys.up('ArrowUp')
    restart(page)
    keys.press('p')
    page.locator('#home').click()
    page.locator('#start').wait_for(state='visible')
    print('PASS WASD, opposite keys, blur, arrows, X, space, R, Esc, resume, restart, P, menu')


def tablet_case(page):
    start(page)
    layout(page, (768,1024))
    page.set_viewport_size(dict(width=1024, height=768))
    layout(page, (1024,768))
    capture(page, 'tablet')
    page.locator('#pause').tap()
    page.locator('#resume').tap()
    wait(page, '!k.paused')
    print('PASS tablet rotate, pause and resume')


def stress_case(page):
    start(page)
    for n in [1, 4, 8]:
        restart(page)
        page.locator('#meter').tap()
        page.locator('#cars').select_option(str(n))
        page.locator('#runMetrics').tap()
        wait(page, f'k.cars==={n} && !k.paused')
        page.keyboard.down('ArrowUp')
        wait(page, 'k.s>15 && k.speed>3')
        page.keyboard.up('ArrowUp')
        page.keyboard.down('ArrowDown')
        wait(page, 'Math.abs(k.speed)<.1')
        page.keyboard.up('ArrowDown')
        # Include a stationary foreground period to ensure >=100 measured intervals.
        page.evaluate("""() => new Promise(done => {
           let count=0
           const read=()=> ++count>105 ? done(true) : requestAnimationFrame(read)
           requestAnimationFrame(read)
        })""")
        page.locator('#meter').tap()
        with page.expect_download() as evidence:
            page.locator('#exportMetrics').tap()
        data = evidence.value.path().read_text()
        assert all(k in data for k in ('平均','最低','1% Low','P95','卡顿','WebGL 2','页面加载'))
        assert f'{n} 车' in data and re.search(r'1% Low [0-9]',data)
        assert int(re.search(r'(\d+) 帧',data)[1]) >= 100
        print('PASS foreground straight acceleration + brake + idle / exported report\n'+data)
        page.locator('#dismiss').tap()
        capture(page, f'stress-{n}')


def loop_case(page):
    """Feed digital steering events to the same UI as a driver. Test code only."""
    import json
    import subprocess
    samples = json.loads(subprocess.check_output(['node','--input-type=module','-e',"""
        import {track} from './track.mjs'
        import {tuning} from './driving.mjs'
        const line=Array.from({length:Math.ceil(track.length*4)}, (_,i)=>{
           const {x,z}=track.at(i/4)
           return [x,z]
        })
        console.log(JSON.stringify({line,length:track.length,base:tuning.halfBase,
          maxSteer:tuning.steering,scale:tuning.steeringSpeedScale}))
    """],cwd=DIST.parent))
    soak = os.environ.get('WK_SOAK') == '1'
    samples['duration'] = 601000 if soak else 0
    start(page)
    page.keyboard.down('ArrowUp')
    page.evaluate("""({line,length,base,maxSteer,scale,duration})=>{
      const start=performance.now()
      let laps=0
      let previous=0,held='',last=-Infinity,peak=0,flight=0,frames=0
      window.loopResult={done:false}
      function key(code,type) {
        if(code) window.dispatchEvent(new KeyboardEvent(type,{code}))
      }
      function steer() {
        const {x,z,s,yaw,speed,offset,seconds,grounded}=snapshot()
        frames++
        if(!grounded) flight++
        peak=Math.max(peak,Math.abs(offset))
        const elapsed=performance.now()-start
        if(previous>length-8 && s<8) laps++
        if((duration ? elapsed>=duration : laps>0 || seconds>50) || peak>6) {
          key(held,'keyup')
          window.loopResult={done:true,previous,s,peak,seconds,flight,frames,laps,elapsed}
          return
        }
        previous=s
        if(seconds-last>=.09) {
          const [tx,tz]=line[Math.floor(((s+14)%length)*4)]
          const need=4*base*Math.sin(Math.atan2(x-tx,z-tz)-yaw)/Math.hypot(x-tx,z-tz)
          const limit=.4*maxSteer/(1+scale*speed**2)
          const next=need>limit?'ArrowLeft':need< -limit?'ArrowRight':''
          if(held!==next){key(held,'keyup');key(next,'keydown');held=next}
          last=seconds
        }
        requestAnimationFrame(steer)
      }
      steer()
    }""", samples)
    for distance,name in [(80,'curve'),(175,'hill'),(295,'ramp'),(339,'jump'),(480,'meadow')]:
        page.wait_for_function("n=>snapshot().s>=n || loopResult.done",arg=distance,timeout=120000)
        if page.evaluate('loopResult.done'):
            break
        k=state(page)
        print('approach',name,'m',round(k['s'],1),'speed',round(k['speed'],1))
        capture(page,name)
    page.wait_for_function("loopResult.done",timeout=samples['duration']+120000)
    page.keyboard.up('ArrowUp')
    r=page.evaluate('loopResult')
    print('steering fixture, app simulation seconds and displayed frames', r)
    assert r['laps'] > 0 and r['flight'] > 0 and r['peak'] < 6
    if soak:
        page.locator('#meter').tap()
        with page.expect_download() as evidence:
            page.locator('#exportMetrics').tap()
        data = evidence.value.path().read_text()
        print(datetime.now(timezone.utc).isoformat(), 'foreground endurance TXT', data, sep='\n')
        assert float(re.search(r'([0-9.]+) 秒', data)[1]) >= 600
        assert '后台 0' in data and '1 车' in data and '1% Low –' not in data
        assert r['laps'] >= 2
        print('PASS >=600 s foreground driving, exported performance report')
    else:
        assert r['previous'] > samples['length']-8 and r['s'] < 8
    print('PASS crossed seam on continuous WebGL drive with airborne frames, no position writes')


def race_case(page):
    """A single real-time browser race. Only normal UI commands, no position or clock edits."""
    page.locator('#race').tap()
    page.locator('#assist').select_option('child')
    page.locator('#difficulty').select_option('mixed')
    assert page.locator('#opponents').input_value() == '7'
    page.locator('#go').tap()
    wait(page, "k.race && k.race.phase==='countdown'")
    layout(page, LANDSCAPE)
    first=state(page)['race']
    assert len(first['rows'])==8 and first['elapsed']==0
    assert len({(r[0], r[3]) for r in first['rows']})==8
    print('PASS 8 grid positions; starting rank',first['rank'])
    capture(page,'grid')
    wait(page, "k.race.phase==='racing' && k.race.elapsed>2")
    page.locator('#pause').tap()
    paused=state(page)['race']
    page.wait_for_timeout(250)
    assert state(page)['race']==paused
    page.locator('#resume').tap()
    page.locator('#meter').tap()
    assert not page.locator('#cars').is_visible()
    assert '8 车竞速' in page.locator('#reading').inner_text()
    page.locator('#dismiss').tap()
    print('PASS field pause, resume, no pressure cars in race')
    wait(page, 'k.drifting && k.charge>.36')
    print('PASS child auto throttle, steering and drift; charge',round(state(page)['charge'],2))
    capture(page,'race')
    for lap in range(1,4):
        page.wait_for_function('(lap)=>snapshot().race.rows[0][1]>=lap',arg=lap,timeout=120000)
        st=state(page)['race']
        print('completed lap',lap,'time',round(st['elapsed'],2),'position',st['rank'])
    page.locator('#results').wait_for(state='visible')
    assert st['phase']=='done' and page.locator('#standings li').count()==8
    assert page.locator('#standings .me span').first.inner_text()==str(st['rank'])
    assert page.locator('#standings .me span').last.inner_text()==page.locator('#resultTime').inner_text()
    remaining = [r for r in st['rows'] if r[2] is None]
    assert len(remaining)==page.locator('#standings li').filter(has_text='还差').count()
    print('PASS remaining distances for',len(remaining),'unfinished opponents')
    print('PASS standings, player and timer',page.locator('#resultTitle').inner_text(),page.locator('#resultTime').inner_text())
    capture(page,'finish')
    page.locator('#retry').tap()
    wait(page,"k.race.phase==='countdown' && k.race.rows[0][1]===0")
    page.locator('#pause').tap()
    page.locator('#home').tap()
    page.locator('#race').tap()
    page.locator('#opponents').select_option('0')
    page.locator('#assist').select_option('expert')
    page.locator('#go').tap()
    wait(page,"k.race.phase==='racing' && k.race.elapsed>.25")
    assert len(state(page)['race']['rows'])==1 and abs(state(page)['speed'])<.1
    print('PASS retry, 0 AI grid, no automatic throttle in expert')


def drift_case(page):
    start(page)
    cdp=page.context.new_cdp_session(page)
    def touch(kind,*buttons):
        points=page.evaluate("""keys=>keys.map((key,id)=>{
          const b=document.querySelector('[data-act='+key+']').getBoundingClientRect()
          return {id,x:b.x+b.width/2,y:b.y+b.height/2}
        })""",list(buttons))
        cdp.send('Input.dispatchTouchEvent', dict(type='touch'+kind,touchPoints=points))
    touch('Start','drive')
    wait(page,'k.s>61 && k.speed>25')
    touch('Start','drive','right','drift')
    charge=page.wait_for_function('''()=>{const k=snapshot()
      return k.drive && k.steer===-1 && k.drift && k.drifting && k.charge>=.36 && k.charge
    }''',timeout=12000)
    touch('End')
    print('PASS 3 simultaneous touch inputs and charge',round(charge.json_value(),2))
    page.wait_for_function('''()=>{const k=snapshot()
      return !k.drive && !k.steer && !k.drift && k.boost>0
    }''',timeout=6000)
    print('PASS burst on drift release, remaining seconds',round(state(page)['boost'],2))
    page.locator('#reset').tap()
    wait(page,'!k.boost && !k.charge && Math.abs(k.speed)<.2')
    touch('Start','drive','left','drift')
    wait(page,'k.drive && k.steer===1 && k.drift')
    page.set_viewport_size(dict(width=390,height=844))
    wait(page,'!k.drive && !k.steer && !k.drift')
    touch('End')
    layout(page,PORTRAIT)
    touch('Start','drive','left','drift')
    wait(page,'k.drive && k.steer===1 && k.drift')
    touch('Cancel')
    wait(page,'!k.drive && !k.steer && !k.drift')
    print('PASS recovery, rotation releases all, portrait 3 fingers and cancellation')


def garage_case(page):
    page.locator('#garage').tap()
    look = {'character':2, 'body':1, 'color':3}
    for name,index in look.items():
        page.locator(f'[data-{name}="{index}"]').tap()
    look.update(skin=0,outfit=0)
    page.wait_for_function("""() => [...document.querySelectorAll('#workshop img')].filter(i=>i.naturalWidth>0).length===7""")
    assert state(page)['choice']==look
    page.locator('#garageDone').tap()
    page.reload()
    wait(page, 'k.choice.color===3')
    assert state(page)['choice']==look
    print('PASS seven rendered previews and three independent choices persisted across reload',look)


def inventory_case(page):
    garage_case(page)
    page.locator('#race').tap()
    page.locator('[data-kind=solo]').tap()
    page.locator('#assist').select_option('child')
    page.locator('#opponents').select_option('1')
    page.locator('#go').tap()
    wait(page, "k.race && k.race.kind==='solo' && k.race.phase==='racing'")
    assert not page.locator('#myTeam').is_visible()
    assert state(page)['choice']=={'character':2,'body':1,'color':3,'skin':0,'outfit':0}
    # Use the actual pickups, regardless of which items were drawn.
    wait(page,'k.race.inventory[0].slots.every(Boolean)')
    print('PASS two natural pickups',state(page)['race']['inventory'][0]['slots'])
    page.keyboard.press('c')
    wait(page,'k.race.inventory[0].selected===1')
    page.keyboard.press('e')
    wait(page,'k.race.inventory[0].selected===0 && !k.race.inventory[0].slots[1]')
    print('PASS C and E used slot 2 before slot 1')
    page.locator('#swapItem').tap()
    wait(page,'k.race.inventory[0].selected===1')
    page.locator('#swapItem').tap()
    wait(page,'k.race.inventory[0].selected===0')
    page.locator('#useItem').tap()
    wait(page,'!k.race.inventory[0].slots[0]')
    page.set_viewport_size(dict(width=390,height=844))
    layout(page, PORTRAIT)
    assert page.locator('#inventory').is_visible()
    page.locator('#pause').tap()
    page.locator('#home').tap()
    page.locator('#race').tap()
    page.locator('[data-kind=pure]').tap()
    page.locator('#go').tap()
    wait(page, "k.race && k.race.kind==='pure'")
    assert not page.locator('#inventory').is_visible()
    page.locator('#pause').tap()
    page.locator('#home').tap()
    page.locator('#start').tap()
    wait(page,'!k.race && !k.paused')
    assert not page.locator('#inventory').is_visible()
    print('PASS mobile swap/use, portrait rotation, pure and free isolation')


def team_case(page):
    page.locator('#race').tap()
    page.locator('[data-kind=team]').tap()
    assert page.locator('#teamSize').input_value()=='4'
    page.locator('#setupGarage').tap()
    page.locator('[data-character="1"]').tap()
    page.locator('[data-body="2"]').tap()
    page.locator('[data-color="4"]').tap()
    page.locator('#garageDone').tap()
    page.locator('#assist').select_option('child')
    page.locator('#difficulty').select_option('mixed')
    page.locator('#go').tap()
    wait(page,"k.race && k.race.kind==='team'")
    assert state(page)['choice']=={'character':1,'body':2,'color':4,'skin':0,'outfit':0}
    teams=[r['team'] for r in state(page)['race']['inventory']]
    assert teams.count('red')==teams.count('blue')==4
    assert page.locator('#myTeam').is_visible()
    layout(page,LANDSCAPE)
    wait(page, "k.race.elapsed>.5")
    print('PASS setup garage, actual 4v4 start with player look',state(page)['choice'],teams)
    capture(page,'team-start')
    # Sample the live race. Drive with the child controls, no timer or state injection.
    seen=0
    for lap in range(1,4):
        page.wait_for_function('(n)=>snapshot().race.rows[0][1]>=n',arg=lap,timeout=150000)
        r=state(page)['race']
        seen=max(seen,sum(bool(x) for x in r['inventory'][0]['slots']))
        print('lap',lap,'rank',r['rank'],'race seconds',round(r['elapsed'],2),'slots',r['inventory'][0]['slots'])
        if lap<3 and any(r['inventory'][0]['slots']):
            page.locator('#useItem').tap()
    assert seen>0
    page.locator('#results').wait_for(state='visible')
    assert page.locator('#standings li.team-red').count()==4
    assert page.locator('#standings li.team-blue').count()==4
    assert ('红队' if r['team']=='red' else '蓝队') in page.locator('#victory').inner_text()
    first=r['winner']
    if r['phase']=='finishing':
        wait(page,"k.race.phase==='done' || k.race.elapsed>"+str(r['elapsed']+1.5))
    end=state(page)['race']
    assert end['winner']==first and end['team']==r['team']
    print('PASS team standings, locked winner',page.locator('#victory').inner_text(),'player timer',
          page.locator('#resultTime').inner_text(),'phase',r['phase'],'remaining simulation advanced',round(end['elapsed']-r['elapsed'],2))


def nitro_case(page):
    page.locator('#route').tap()
    page.locator('#atlas [data-course=bay]').tap()
    wait(page,"k.track==='bay'")
    page.locator('#start').tap()
    wait(page,"!k.race && !k.paused && k.track==='bay'")
    assert not page.locator('#nitro').is_visible()
    page.locator('#pause').tap()
    page.locator('#home').tap()
    page.locator('#race').tap()
    page.locator('[data-kind=pure]').tap()
    page.locator('#track').select_option('grass')
    page.locator('#assist').select_option('child')
    page.locator('#opponents').select_option('0')
    page.locator('#go').tap()
    wait(page,"k.track==='grass' && k.race?.nitro>=1")
    assert page.locator('#nitro').is_visible()
    page.keyboard.press('n')
    wait(page,'k.burn>0')
    print('PASS bay free drive, switch to grass, pure drift and keyboard nitro')
    wait(page,'k.burn===0 && k.race.nitro>=1')
    page.locator('#nitro').tap()
    wait(page,'k.burn>0')
    print('PASS second natural charge and touch nitro')


def festival_case(page):
    page.locator('#family:enabled').wait_for()
    assert page.locator('#raceRoutes [data-course]').count()==5
    assert page.locator('#raceRoutes section').count()==3
    page.locator('#race').tap()
    page.locator('#raceRoutes [data-course=ranch]').tap()
    page.locator('[data-kind=team]').tap()
    page.locator('#assist').select_option('child')
    page.locator('#teamSize').select_option('2')
    assert page.locator('#track').input_value()=='ranch'
    sizes=[(844,390),(568,320),(390,844),(768,1024),(1280,720)]
    for w,h in sizes:
        page.set_viewport_size(dict(width=w,height=h))
        page.wait_for_timeout(110)
        overflow=page.evaluate("()=>{const b=document.getElementById('setup');return [b.scrollWidth-b.clientWidth,b.scrollHeight-b.clientHeight]}")
        print('setup overflow x,y',w,h,overflow)
        assert not overflow[0]
        if (w,h)==sizes[0]:capture(page,'selection')
    page.set_viewport_size(dict(width=844,height=390))
    page.locator('#go').tap()
    wait(page,"k.race?.phase==='countdown'")
    page.locator('#countdown').tap()
    assert not page.locator('#countdown').is_visible()
    assert state(page)['track']=='ranch'
    print('PASS graphical selection, two series, skippable lights, 4 karts on ranch')
    for w,h in sizes:
        page.set_viewport_size(dict(width=w,height=h))
        page.wait_for_timeout(150)
        result=page.evaluate("""()=>{
          const ids=['#map','#meter','#reset','#pause','#raceHud','#useItem','#swapItem',...[...document.querySelectorAll('[data-act]')].map(e=>'[data-act='+e.dataset.act+']')]
          const boxes=ids.map(key=>document.querySelector(key).getBoundingClientRect())
          const problems=[]
          for(let i=0;i<ids.length;i++) {
            const a=boxes[i]
            if(a.left<0||a.top<0||a.right>innerWidth+1||a.bottom>innerHeight+1) problems.push('edge '+ids[i])
            if(i>0 && i!==4 && !document.querySelector(ids[i]).contains(document.elementFromPoint(a.x+a.width/2,a.y+a.height/2))) problems.push('blocked '+ids[i])
            for(let j=0;j<i;j++){
              const b=boxes[j]
              if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1) problems.push([ids[i],ids[j]])
            }
          }
          return problems
        }""")
        print('HUD collisions',w,h,result)
        assert not result
        dots=page.evaluate("""()=>{const data=document.getElementById('map').getContext('2d').getImageData(0,0,320,238).data
          let arrow=0, ally=0, other=0
          for(let i=0;i<data.length;i+=4) {
            if(data[i]===255&&data[i+1]===223&&data[i+2]===0)arrow++
            if(data[i]===82&&data[i+1]===249)ally++
            if(data[i]===255&&data[i+1]===81)other++
          }
          return [arrow,ally,other]
        }""")
        assert min(dots)>5, dots
    wait(page,"k.race.phase==='racing' && k.race.elapsed>1")
    assert state(page)['registrations']==1
    print('PASS map rendered, no blocked controls, orientations and assistance')
    page.locator('#pause').tap()
    page.locator('#home').tap()
    page.locator('#route').tap()
    page.locator('#atlas [data-course=bay]').tap()
    page.locator('#start').tap()
    wait(page,"k.track==='bay' && !k.paused && !k.race")
    print('PASS alternate course to free driving')


def shop_case(page):
    page.locator('#race:enabled').wait_for()
    page.locator('#shop').tap()
    assert page.locator('#purchase').is_disabled()
    assert page.locator('#products button').count()==11
    for w,h in [(844,390),(568,320),(390,844),(1280,720)]:
        page.set_viewport_size(dict(width=w,height=h))
        page.wait_for_timeout(90)
        visible=page.evaluate("""() => {
          const dialog=document.querySelector('#store')
          const ok=[...dialog.querySelectorAll('button')].every(btn=>{
            const r=btn.getBoundingClientRect()
            return btn.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
          })
          return ok && dialog.scrollWidth<=dialog.clientWidth
        }""")
        assert visible,(w,h)
    page.set_viewport_size(dict(width=844,height=390))
    page.locator('#closeStore').tap()
    # Seed this disposable browser only, separate from the production game.
    key='wonder-kart.collection.v1'
    page.evaluate("k=>localStorage.setItem(k,JSON.stringify({coins:4100,owned:[],paid:[]}))",key)
    page.reload()
    page.locator('#race:enabled').wait_for()
    page.locator('#shop').tap()

    def money():
        return page.evaluate("k=>JSON.parse(localStorage.getItem(k)).coins",key)

    def buy(kind,i,cost):
        before=money()
        page.locator(f'[data-product="{kind}-{i}"]').tap()
        page.locator('#purchase').tap()
        assert page.locator('#confirmOrder').is_visible()
        assert money()==before
        page.locator('#pay').tap()
        page.locator('#confirmOrder').wait_for(state='hidden')
        assert money()==before-cost
    page.locator('#purchase').tap()
    page.locator('#cancelOrder').tap()
    assert money()==4100
    buy('body',3,1000)
    page.locator('[data-tab=character]').tap()
    assert page.locator('#products button').count()==10
    buy('character',4,500)
    page.locator('[data-tab=skin]').tap()
    assert page.locator('#products button').count()==12
    buy('outfit',3,800)
    buy('skin',2,800)
    page.locator('#closeStore').tap()
    page.locator('#garage').tap()
    assert state(page)["choice"]["body"]==0
    page.locator('[data-outfit="3"]').tap()
    page.locator('[data-skin="2"]').tap()
    page.locator('[data-body="0"]').tap()
    wait(page,'k.choice.body===0 && k.choice.skin===2')
    page.locator('[data-body="3"]').tap()
    page.locator('[data-color="5"]').tap()
    page.locator('#garageDone').tap()
    page.reload()
    expected=dict(character=3,outfit=3,skin=2,body=3,color=5)
    wait(page,'k.choice.skin===2')
    assert state(page)['choice']==expected and money()==1000
    print('PASS shop hit targets x4, insufficient funds, cancel, four purchases, suit, wrap, re-equip + refresh')
    page.locator('#race').tap()
    page.locator('#raceRoutes [data-course=harbor]').tap()
    page.locator('[data-kind=pure]').tap()
    page.locator('#assist').select_option('child')
    page.locator('#opponents').select_option('1')
    page.locator('#difficulty').select_option('0')
    page.locator('#go').tap()
    wait(page,"k.race?.phase==='racing' && k.speed>2")
    assert state(page)['race']['looks'][0]==expected
    page.locator('#pause').tap()
    page.locator('#home').tap()
    assert money()==1000
    print('PASS actual harbor race uses purchased look, exit without a reward')
    if os.getenv('WK_SHOP_FINISH')=='1':
        page.locator('#race').tap()
        page.locator('#go').tap()
        page.locator('#reward').wait_for(state='visible',timeout=210000)
        assert state(page)['race']['rows'][0][1]==3
        reward=70 if state(page)['race']['rank']==1 else 25
        assert money()==1000+reward
        page.reload()
        page.locator('#race:enabled').wait_for()
        assert money()==1000+reward
        print('PASS three laps paid once, persisted after reload',reward)


def stocked_case(page):
    page.locator('#race:enabled').wait_for()
    page.evaluate("""localStorage.setItem('wonder-kart.collection.v1',JSON.stringify({coins:850,owned:['body','character','outfit','skin'].flatMap((k,i)=>Array.from({length:[9,8,5,5][i]},(_,j)=>k+':'+j)),paid:[],look:{character:0,body:0,skin:4,color:3}}))""")
    def tap(selector):page.locator(selector).tap()
    tap('#garage')
    tap('#bodies .pickerNext');tap('#bodies .pickerNext');tap('[data-body="8"]')
    tap('#characters .pickerNext');tap('[data-character="7"]')
    tap('[data-color="5"]')
    wait(page,'k.choice.body===8 && k.choice.skin===4 && k.choice.character===7 && k.choice.color===5')
    assert page.locator('#workshop').evaluate('e=>e.clientWidth>=e.scrollWidth')
    tap('[data-outfit="4"]')
    wait(page,'k.choice.outfit===4 && k.choice.character===2')
    tap('#garageDone')
    print('PASS final packaged build · 568x320 touch, fully stocked garage, paging to 9th kart/8th driver, six colors, garage suit + matching character, wrap retained')


CASES = dict(stocked=((568,320),stocked_case),shop=(LANDSCAPE,shop_case),festival=(LANDSCAPE,festival_case),nitro=(LANDSCAPE,nitro_case), inventory=(LANDSCAPE,inventory_case), team=(LANDSCAPE,team_case), race=(LANDSCAPE,race_case), drift=(LANDSCAPE,drift_case), loop=(LANDSCAPE, loop_case), touch=(LANDSCAPE, touch_case), desktop=((1280,720), desktop_case),
             tablet=((768,1024), tablet_case), stress=(LANDSCAPE, stress_case))


def run(browser, origin, case):
    (w,h), check = CASES[case]
    touch = case != 'desktop'
    page = browser.new_page(viewport=dict(width=w,height=h), is_mobile=touch, has_touch=touch)
    page.set_default_timeout(90000)
    page.add_init_script(PROBE + (COUNT if case == 'touch' else ''))
    sockets, errors, responses, blocked = [], [], [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('websocket', lambda ws: sockets.append(ws.url))
    page.on('response', lambda r: responses.append((r.url, r.status)))

    def local_only(route):
        if route.request.url.startswith(origin):
            route.continue_()
        else:
            blocked.append(route.request.url)
            route.abort()

    page.route('**/*', local_only)
    print(datetime.now(timezone.utc).isoformat(), case, 'viewport', w, h, 'touch', touch)
    assert page.goto(origin).status == 200
    check(page)
    assert not sockets and not errors and not blocked, (sockets, errors, blocked)
    assert all(url.startswith(origin) and status == 200 for url, status in responses), responses
    assert {origin,origin+'style.css',origin+'app.js'} <= {url.split('?')[0] for url,_ in responses}
    print('PASS /Wonder-Kart/ static, no errors, no sockets, no external resources')
    page.context.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cases', nargs='*', help='nitro inventory team race drift loop touch desktop tablet stress (default all)')
    args = parser.parse_args()
    with TemporaryDirectory() as root, sync_playwright() as pw:
        app = Path(root) / 'Wonder-Kart'
        app.mkdir()
        for name in os.listdir(DIST):
            shutil.copyfile(DIST/name, app/name)
        with ThreadingHTTPServer(('127.0.0.1',0), partial(Quiet,directory=root)) as http:
            Thread(target=http.serve_forever,daemon=True).start()
            try:
                browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'),
                                             args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                print('Chromium', browser.version, 'SwiftShader, cloud CPU, CSS viewport and touch emulation')
                for case in args.cases or CASES:
                    run(browser, f'http://127.0.0.1:{http.server_port}/Wonder-Kart/', case)
                browser.close()
            finally:
                http.shutdown()
