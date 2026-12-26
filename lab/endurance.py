"""Optional ten-minute, foreground, one-car run. Desktop software rendering only."""
import os
import shutil
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright

def stamp():
    return datetime.now(timezone.utc).isoformat()

with ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory='dist')) as http, sync_playwright() as pw:
    Thread(target=http.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
    page = browser.new_page(viewport={'width':390, 'height':844})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto('http://127.0.0.1:%d/?lab=1' % http.server_port)
    page.wait_for_function("document.querySelector('#fps').textContent !== '–'")
    print(stamp(), 'Chromium', browser.version, '1 car, auto repeat straight drive, software rendering, shared CPU')
    page.keyboard.down('ArrowUp')
    # Exercise the same gas and restart handlers repeatedly. No change to the scene or clock.
    page.evaluate("""() => {
      window.runs = 0
      window.endurance = setInterval(()=>{
        const msg = document.querySelector('#hint').textContent
        if (msg.includes('终点')) {
          document.querySelector('#again').click()
          window.dispatchEvent(new KeyboardEvent('keydown', {code:'ArrowUp'}))
          window.runs++
        }
      },250)
    }""")
    for minute in range(1,11):
        page.wait_for_timeout(60000)
        print(stamp(), minute, 'min, completed', page.evaluate('runs'), 'FPS', page.locator('#fps').inner_text())
    page.evaluate('clearInterval(window.endurance)')
    page.keyboard.up('ArrowUp')
    page.locator('#meter').click()
    reading = page.locator('#reading').inner_text()
    print(reading)
    assert float(reading.split(' · ')[1].split()[0]) >= 600 and not errors, errors
    assert page.evaluate('runs') >= 1
    print('PASS duration and repeat driving only, not hardware acceptance')
    browser.close()
    http.shutdown()
