"""Check the built probe on the local HTTP service. Never print a room key."""
import os
import shutil
from datetime import datetime, timezone

from playwright.sync_api import sync_playwright

url = 'http://127.0.0.1:' + os.getenv('PORT', '3000') + '/'
errors = []


def load(browser, w, h, touch):
    page = browser.new_page(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch)
    page.on('pageerror', lambda error: errors.append(str(error)))
    responses = []
    page.on('response', lambda r: responses.append((r.status, r.url)))
    assert page.goto(url).status == 200
    page.wait_for_function("document.querySelector('#fps').textContent !== '–'")
    assert all(status == 200 and link.startswith(url) for status, link in responses)
    metrics = page.evaluate("""() => {
      const gl = document.querySelector('canvas').getContext('webgl2')
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      const buttons = [...document.querySelectorAll('header button,.controls button,#meter')]
      return {renderer:ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
        size:[gl.drawingBufferWidth, gl.drawingBufferHeight],
        loadMs: performance.getEntriesByType('navigation')[0].loadEventEnd,
        hitTargets:buttons.every(b=>{
          const {x,y,width,height}=b.getBoundingClientRect()
          return x>=0 && y>=0 && x+width<=innerWidth && y+height<=innerHeight &&
            b.contains(document.elementFromPoint(x+width/2,y+height/2))
        })}
    }""")
    print(w, h, 'touch' if touch else 'desktop', metrics)
    assert metrics['hitTargets'] and min(metrics['size']) > 0
    return page


def drive(browser, w, h, touch):
    page = load(browser, w, h, touch)
    if os.getenv('CAPTURE') and w in (390, 1180):
        page.screenshot(path=os.path.join(os.environ['CAPTURE'], f'lab-{w}.png'), timeout=60000)
    if touch:
        cdp = page.context.new_cdp_session(page)
        button = page.locator('[data-act=drive]').bounding_box()
        point = {k: button[k] + button[size]/2 for k, size in [('x', 'width'), ('y', 'height')]}
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [point]})
    else:
        page.keyboard.down('ArrowUp')
    page.wait_for_function("Number(document.querySelector('#distance').textContent) >= 5")
    print('motion', page.locator('#meter').inner_text().replace('\n', ' '))
    if touch:
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        page.wait_for_function("!document.querySelector('[data-act=drive]').classList.contains('on')")
    else:
        page.keyboard.up('ArrowUp')
    page.keyboard.down('ArrowDown')
    page.wait_for_function("document.querySelector('#speed').textContent === '0'")
    page.keyboard.up('ArrowDown')
    page.locator('#meter').click()
    print('braked', page.locator('#reading').inner_text())
    page.locator('#dismiss').click()
    page.locator('#again').click()
    page.wait_for_function("document.querySelector('#distance').textContent === '0'")
    print('PASS accelerate, brake, telemetry, retry')
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
    print(datetime.now(timezone.utc).isoformat(), 'Chromium', browser.version, url)
    for viewport in [(390, 844, True), (844, 390, True), (768, 1024, True), (1180, 690, False)]:
        drive(browser, *viewport)
    a = load(browser, 600, 420, False)
    a.locator('#room').click()
    a.locator('#create').click()
    a.wait_for_function("document.querySelector('#state').textContent.startsWith('1/2')")
    b = load(browser, 390, 650, True)
    b.locator('#room').click()
    b.locator('#key').fill(a.locator('#key').input_value())
    b.locator('#join').click()
    for p in (a, b):
        p.wait_for_function("document.querySelector('#stats').textContent.includes('收到 ') && parseInt(document.querySelector('#stats').textContent.split(' ')[1]) >= 5")
        print('browser WS', p.locator('#stats').inner_text())
    b.locator('#leave').click()
    a.wait_for_function("document.querySelector('#state').textContent.startsWith('1/2')")
    assert not errors, errors
    print('PASS two local browser contexts, room join, bidirectional RTT, leave, no page errors')
    browser.close()
