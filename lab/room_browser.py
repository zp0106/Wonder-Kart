"""Run after npm run build. Starts a disposable WS server on localhost only."""
from contextlib import contextmanager
from datetime import datetime, timezone
import json
import math
import os
from pathlib import Path
import re
import secrets
import shutil
from subprocess import DEVNULL, PIPE, Popen
import sys
import traceback

from playwright.sync_api import expect, sync_playwright


@contextmanager
def serve(password):
    env = dict(os.environ, WK_PASS=password, PORT='0')
    for name in ('CODEX_PREVIEW_HOST', 'WK_ORIGIN'):
        env.pop(name, None)
    with Popen(['node', 'serve.mjs'], cwd=Path(__file__).parent, env=env,
               stdout=PIPE, stderr=DEVNULL, text=True) as server:
        try:
            line = server.stdout.readline()
            assert "127.0.0.1" in line
            port = int(re.search(r'port:\s*(\d+)', line)[1])
            yield f'http://127.0.0.1:{port}/'
        finally:
            server.terminate()


class Client:
    def __init__(self, browser, url, mobile, private):
        self.tokens = []
        self.moving = self.pongs = 0
        self.private = private
        self.errors = []
        page = self.page = browser.new_page(
            viewport={'width': 390 if mobile else 580, 'height': 480},
            is_mobile=mobile, has_touch=mobile)
        page.on('pageerror', lambda e: self.errors.append(type(e).__name__))
        page.on('websocket', lambda ws: ws.on('framereceived', self.observe))
        assert page.goto(url + '?lab=1').status == 200
        page.locator('#room').click()
        expect(page.locator('#pass')).to_be_visible()

    def observe(self, data):
        packet = json.loads(data)
        if packet['type'] == 'joined':
            self.tokens.append(packet['token'])
            self.private.update((packet['code'], packet['token']))
        elif packet['type'] == 'pong':
            self.pongs += 1
        elif packet['type'] == 'state':
            if not all(math.isfinite(packet[k]) for k in ('x', 'z', 'speed', 'yaw')):
                self.errors.append('invalid-pose')
            if packet['speed'] > 0.5 and abs(packet['z']) > 0.1:
                self.moving += 1

    def check_report(self, kind):
        self.page.locator('#copyReport').click()
        report = self.page.locator('#reportText').input_value()
        assert not any(value in report for value in self.private)
        assert all(label in report for label in (
            kind, 'P50', 'P95', 'DNS', 'TLS', 'app.js', 'style.css', 'VPN 未确认'))
        assert '127.0.0.1' not in report
        latency = re.search(r'P50 ([0-9.]+) / P95 ([0-9.]+) ms', report)
        assert latency and float(latency[1]) <= float(latency[2])
        print(kind, 'P50/P95 ms', *latency.groups())

    def state(self, text):
        expect(self.page.locator('#state')).to_contain_text(text, timeout=15000)

    def drive(self, peer):
        self.page.locator('#close').click()
        self.page.keyboard.down('ArrowUp')
        self.page.wait_for_function("Number(document.querySelector('#distance').textContent) >= 3")
        self.page.keyboard.up('ArrowUp')
        self.page.locator('#room').click()
        # The peer keeps its diagnostics open while driving frames arrive.
        for _ in range(100):
            if peer.moving >= 2:
                return
            peer.page.wait_for_timeout(50)
        raise AssertionError('missing movement')


def test(browser, url, password):
    nickname_a, nickname_b = '测验甲', '测验乙'
    private = {password, nickname_a, nickname_b}
    a = Client(browser, url, False, private)
    a.page.locator('#pass').fill('wrong-' + password)
    a.page.locator('#create').click()
    a.state('口令无效')
    assert not a.tokens
    print('PASS wrong pass rejected')

    a.page.locator('#pass').fill(password)
    a.page.locator('#diagnose').click()
    a.state('诊断完成')
    expect(a.page.locator('#stats')).to_contain_text('收到 6 / 6')
    a.check_report('单端至服务器')
    print('PASS one-click echo 6/6 and sanitized single-end report')

    b = Client(browser, url, True, private)
    a.page.locator('#pass').fill(password)
    a.page.locator('#name').fill(nickname_a)
    a.page.locator('#create').click()
    a.state('1/2')
    code = a.page.locator('#key').input_value()
    assert re.fullmatch(r'\d{6}', code)
    b.page.locator('#pass').fill(password)
    b.page.locator('#name').fill(nickname_b)
    b.page.locator('#key').fill(code)
    b.page.locator('#join').click()
    for client in (a, b):
        client.state('2/2')
        for name in (nickname_a, nickname_b):
            expect(client.page.locator('#members')).to_contain_text(name + ' 在线')
        assert client.page.locator('#pass').input_value() == ''
    print('PASS two browser contexts joined, both nicknames and member counts visible')

    if '--alternating' in sys.argv:
        # Only one viewport renders at a time.
        a.drive(b)
        b.drive(a)
    else:
        # Render both scenes. Check the remote speed display as well as the raw poses.
        for client in (a, b):
            client.page.locator('#close').click()
        for client in (a, b):
            client.page.keyboard.down('ArrowUp')
        for client in (a, b):
            client.page.wait_for_function("Number(document.querySelector('#distance').textContent) >= 3")
            expect(client.page.locator('#mode')).to_have_text(
                re.compile(r'对端 [1-9][0-9]* km/h'), timeout=20000)
        for client in (a, b):
            client.page.keyboard.up('ArrowUp')
            client.page.locator('#room').click()
        print('PASS both panels closed, both HUDs displayed a positive remote speed')
    for client in (a, b):
        client.page.wait_for_function(
            "Number(document.querySelector('#stats').textContent.split(' ')[1]) >= 6")
        assert client.pongs >= 6 and client.moving >= 2
        client.check_report('双端往返')
        print('inbound pongs', client.pongs, 'moving vehicle frames', client.moving)
        stats = client.page.locator('#stats').text_content()
        for label in ['成功率', '超时或中断', '乱序/重复', '对端序号缺口']:
            print(label, re.search(label + r' ([0-9.]+%?)', stats)[1])
    print('PASS bidirectional WS, finite moving poses and sanitized paired reports')

    b.page.context.set_offline(True)
    b.state('尝试重连')
    a.state('1/2')
    expect(a.page.locator('#members')).to_contain_text(nickname_b + ' 离线')
    b.page.context.set_offline(False)
    for client in (a, b):
        client.state('2/2')
    assert len(b.tokens) == 2 and b.tokens[0] != b.tokens[1]
    expect(b.page.locator('#stats')).to_contain_text('恢复 1')
    for client in (a, b):
        count = client.pongs
        client.page.wait_for_timeout(1600)
        assert client.pongs > count
    print('PASS simulated offline/online, automatic resume, token rotation, new replies')

    b.page.locator('#leave').click()
    b.state('已退出房间')
    a.state('1/2')
    expect(a.page.locator('#members')).not_to_contain_text(nickname_b)
    a.page.locator('#leave').click()
    a.state('已退出房间')
    assert not a.errors and not b.errors
    print('PASS explicit leave and roster cleanup, no page errors')


if __name__ == '__main__':
    try:
        password = secrets.token_urlsafe(24)
        with serve(password) as url, sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
            print(datetime.now(timezone.utc).isoformat(), 'Chromium', browser.version,
                  'same-host HTTP/WS loopback, simulated mobile viewport, short UI test')
            test(browser, url, password)
            browser.close()
    except Exception as error:
        # Playwright exception strings can contain filled values, selectors and page state.
        lines = [frame.lineno for frame in traceback.extract_tb(error.__traceback__)
                 if frame.filename == __file__]
        print('FAIL', type(error).__name__, 'room_browser.py lines', lines)
        raise SystemExit(1) from None
