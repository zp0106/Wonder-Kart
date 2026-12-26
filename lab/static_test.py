"""Serve only dist/ on an ephemeral loopback port. No room backend."""
import os
import shutil
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright

with ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory='dist')) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    print(datetime.now(timezone.utc).isoformat(), browser.version, 'static only, 390x844')
    origin = 'http://127.0.0.1:' + str(server.server_port)
    errors = []
    sockets = []
    requests = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('websocket', lambda ws: sockets.append(ws.url))
    page.on('request', lambda req: requests.append(req.url))
    assert page.goto(origin + '?lab=1').status == 200
    page.wait_for_function("document.querySelector('#fps').textContent !== '–'")
    page.keyboard.press('r')
    page.keyboard.down('ArrowUp')
    page.wait_for_function("document.querySelector('#hint').textContent.includes('已到终点')", timeout=90000)
    page.keyboard.up('ArrowUp')
    assert page.locator('#distance').inner_text() == '180'
    print('finish', page.locator('#meter').inner_text().replace('\n', ' '))
    page.locator('#meter').click()
    print(page.locator('#reading').inner_text())
    assert not errors and not sockets and all(u.startswith(origin + '/') for u in requests)
    print('PASS no room backend, no sockets or off-origin requests, 180 m reached')
    browser.close()
    server.shutdown()
