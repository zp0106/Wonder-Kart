"""Exercise the real WebGL scene with Chromium touch input. No mobile hardware."""
import os
import shutil
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright
from room_browser import serve
import secrets

with serve(secrets.token_hex(12)) as origin, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
    page = browser.new_page(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True)
    page.set_default_timeout(90000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(origin + '?lab=1')
    page.wait_for_function("document.querySelector('#fps').textContent !== '–'")
    print(datetime.now(timezone.utc).isoformat(), browser.version, 'emulated touch / WebGL 2')
    cdp = page.context.new_cdp_session(page)

    def fingers(event,*actions):
        points = []
        for i, action in enumerate(actions):
            r = page.locator('[data-act='+action+']').bounding_box()
            points.append(dict(x=r['x']+r['width']/2,y=r['y']+r['height']/2,id=i))
        cdp.send('Input.dispatchTouchEvent', dict(type='touch'+event,touchPoints=points))

    for direction in ('left','right'):
        fingers('Start','drive')
        fingers('Start','drive',direction)
        assert page.locator('button.on').count()==2
        page.wait_for_function("document.querySelector('#hint').textContent.includes('超出')")
        print('PASS simultaneous drive +',direction,'until lateral exit',page.locator('#distance').inner_text(),'m')
        fingers('End')
        page.locator('#again').tap()
    for event in ('blur','pagehide','orientationchange'):
        fingers('Start','drive')
        page.evaluate('evt=>window.dispatchEvent(new Event(evt))',event)
        assert not page.locator('button.on').count()
        fingers('End')
    fingers('Start','drive')
    fingers('Cancel')
    assert not page.locator('button.on').count()
    print('PASS release on blur, pagehide, orientationchange, touchcancel (simulated)')
    for w,h,cars in [(844,390,4),(390,844,8),(390,844,1)]:
        page.set_viewport_size({'width':w,'height':h})
        page.wait_for_function('w=>document.querySelector("canvas").width===w',arg=w)
        page.locator('#meter').tap()
        page.locator('#cars').select_option(str(cars))
        page.locator('#runMetrics').tap()
        page.wait_for_function("document.querySelector('#fps').textContent !== '–'")
        assert page.locator('#mode').inner_text().startswith(str(cars) if cars!=1 else '单车')
        if os.getenv('CAPTURE'):
            page.screenshot(path=os.path.join(os.environ['CAPTURE'],f'r1-{cars}.png'))
        page.locator('#meter').tap()
        with page.expect_download() as dl:
            page.locator('#exportMetrics').tap()
        data = dl.value.path().read_text()
        assert all(k in data for k in ['平均','最低','1% Low','P95','卡顿','WebGL 2','页面加载'])
        print('PASS rotate, mode, report export', w,h,data.splitlines()[1])
        page.locator('#dismiss').tap()
    assert not errors, errors
    browser.close()
