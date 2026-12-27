"""Offline check of the optional single-file HTML. No server, profiles or hosted origin."""
from pathlib import Path
import sys
import shutil
from playwright.sync_api import sync_playwright
from drive_test import PROBE, wait, capture

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),
        args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':844,'height':390},has_touch=True,is_mobile=True)
    page.evaluate("() => {" + PROBE + "}")
    page.set_default_timeout(40000)
    page.context.set_offline(True)
    errors,requests=[],[]
    page.on('pageerror',lambda e:errors.append(str(e)[:80]))
    page.on('request',lambda req:requests.append(req.url.split(':')[0]))
    page.on('websocket',lambda ws:requests.append('socket'))
    page.set_content(Path(sys.argv[1]).read_text(encoding='utf-8'))
    page.locator('#race:enabled').wait_for()
    print('PASS',browser.version,'offline set_content menu ready, no login')
    page.locator('#garage').tap()
    for k,i in [('character',2),('body',1),('color',3)]:
        page.locator(f'[data-{k}="{i}"]').tap()
    page.locator('#garageDone').tap()
    page.locator('#race').tap()
    page.locator('#raceRoutes [data-course=harbor]').tap()
    page.locator('[data-kind=solo]').tap()
    page.locator('#opponents').select_option('2')
    page.locator('#assist').select_option('child')
    page.locator('#go').tap()
    wait(page,"k.track==='harbor' && k.race?.elapsed>2 && k.speed>6")
    assert page.evaluate('snapshot().choice')==dict(character=2,body=1,color=3,skin=0,outfit=0)
    assert page.locator('#inventory').is_visible()
    capture(page,'harbor')
    assert not errors, errors
    assert set(requests)<={'data','file'}, requests
    print('PASS harbor 3 karts solo, assisted acceleration, costume, slots, no requests to any host, no sockets')
    browser.close()
