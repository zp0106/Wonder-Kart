from pathlib import Path
import os
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
root=Path(__file__).parent
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'), headless=True,args=['--no-sandbox'])
    a=browser.new_context(); b=browser.new_context()
    pa=a.new_page(); pb=b.new_page()
    for page in (pa,pb): page.goto(url)
    pa.locator('#host').click(); pa.wait_for_function("document.querySelector('#out').value.startsWith('WKLAN1:')")
    offer=pa.locator('#out').input_value()
    pb.locator('#guest').click(); pb.locator('#incoming').fill(offer);pb.locator('#apply').click()
    pb.wait_for_function("document.querySelector('#out').value.startsWith('WKLAN1:')")
    answer=pb.locator('#out').input_value()
    pa.locator('#incoming').fill(answer);pa.locator('#apply').click()
    for page in (pa,pb): page.wait_for_function("document.querySelector('#status').textContent.includes('直连已建立')",timeout=25000)
    for page in (pa,pb):
        page.locator('#probe').click()
        page.wait_for_function("document.querySelector('#result').textContent.includes('12 / 12')",timeout=20000)
        print(page.locator('#result').inner_text())
    print('PASS two isolated Chromium browser sessions, no ICE servers, 24 mirrored packets')
    browser.close()
server.shutdown()
