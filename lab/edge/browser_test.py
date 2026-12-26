"""Authorized post-deployment regression for the R1 family URL only."""
from datetime import datetime, timezone
import os
import shutil
import sys
import re
from playwright.sync_api import sync_playwright, expect

origin = 'https://wonder-kart-family-r1.stripedoasis.chatgpt.site'
secret = sys.stdin.readline().strip()
assert len(secret) >= 12
phase = 'start'
race = '--race' in sys.argv or '--team' in sys.argv
if race:
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from drive_test import PROBE, race_case, team_case
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
        print(datetime.now(timezone.utc).isoformat(), 'Chromium', browser.version, 'clean, emulated touch, cloud')
        pages, errors = [], []
        for device in (('A',) if race else ('A','B')):
            phase = 'HTTPS'
            size = (844,390) if race else (390,844)
            page = browser.new_page(viewport=dict(zip(('width','height'),size)), is_mobile=True, has_touch=True)
            if race:
                page.add_init_script(PROBE)
                sockets=[]
                page.on('websocket',lambda ws:sockets.append(ws.url))
            pages.append(page)
            page.on('pageerror', lambda e: errors.append(type(e).__name__))
            response = page.goto(origin)
            assert response.status == 200 and page.url == origin + '/'
            phase = 'gate'
            form = page.locator('form')
            assert form.evaluate('(form) => form.action') == origin + '/enter'
            page.locator('input[name=pass]').fill(secret)
            with page.expect_response(origin + '/enter') as post:
                page.locator('button').click()
            login = post.value
            print(device,'gate referrer policy',response.headers.get('referrer-policy'),
                  'POST same origin',login.request.headers.get('origin')==origin,'HTTP',login.status)
            assert login.status == 303
            phase = 'game'
            page.set_default_timeout(60000)
            if race:
                assert page.url == origin + '/'
                (team_case if "--team" in sys.argv else race_case)(page)
                assert not sockets and not errors
                print('PASS hosted game, no room connections or page errors')
                browser.close()
                sys.exit(0)
            page.locator('#start').click()
            page.locator('#fps').wait_for(state='visible')
            expect(page.locator('#fps')).to_have_text(re.compile(r'[0-9]+'), timeout=30000)
            assert page.url == origin + '/'
            print(device,'PASS real form, secure redirect, loaded game, FPS visible')
            page.keyboard.down('ArrowUp')
            expect(page.locator('#speed')).to_have_text(re.compile(r'^[1-9][0-9]+$'),timeout=30000)
            page.keyboard.up('ArrowUp')
            page.locator('#pause').click()
            page.locator('#home').click()
            page.locator('#lab').click()
            page.locator('#room').wait_for(state='visible')
            assert page.url == origin + '/?lab=1'
            print(device,'PASS acceleration, pause, home, R1 technical entry')
            phase = 'room'
            page.locator('#room').click()
            page.locator('#pass').fill(secret)
            page.locator('#name').fill(device)
            if device == 'A':
                page.locator('#create').click()
                expect(page.locator('#state')).to_contain_text('1/2', timeout=20000)
                code = page.locator('#key').input_value()
                assert len(code)==6
            else:
                page.locator('#key').fill(code)
                page.locator('#join').click()
        phase = 'paired'
        for page in pages:
            expect(page.locator('#state')).to_contain_text('2/2', timeout=20000)
            expect(page.locator('#stats')).to_contain_text(re.compile(r'收到 ([5-9]|[1-9][0-9]+) /'), timeout=20000)
            assert 'WSS' in page.locator('#stats').inner_text()
        print('PASS two separate cloud browser contexts, two seats and >=5 WSS replies each')
        for page in pages:
            page.locator('#leave').click()
        assert not errors
        print('PASS leave and no page errors')
        browser.close()
except Exception as exc:
    print('FAIL',phase,type(exc).__name__, 'line',exc.__traceback__.tb_lineno)
    sys.exit(1)
