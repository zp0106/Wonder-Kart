from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import hashlib
import subprocess
import threading
from playwright.sync_api import sync_playwright

REV = "b1fe8088eca8bd0dfb6efbb555a0100a29ec9548"
BASE = f"https://raw.githubusercontent.com/godotengine/godot-demo-projects/{REV}/"
FILES = {"index.html", "index.js", "index.icon.png", "index.png", "index.audio.worklet.js", "index.audio.position.worklet.js", "index.wasm"}


class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        name = self.path[1:] or "index.html"
        if name == "index.pck":
            data = Path("truck.pck").read_bytes()
        elif name in FILES:
            address = BASE + ("" if name == "index.wasm" else "3d/truck_town/") + name
            data = subprocess.check_output(["curl", "-fsSL", "--max-time", "60", address])
            if name == "index.html":
                data = data.replace(b"11633340", str(Path("truck.pck").stat().st_size).encode())
        else:
            self.send_error(404)
            return
        print(name, len(data), hashlib.sha256(data).hexdigest())
        self.send_response(200)
        self.send_header("Content-Type", self.guess_type(name))
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server, sync_playwright() as pw:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium", headless=True)
    print("Chromium", browser.version)
    page = browser.new_page(viewport={"width": 480, "height": 270})
    page.on("console", lambda msg: print(msg.type, msg.text[:300]))
    page.on("pageerror", lambda e: print("Exception", e))
    page.goto(f"http://127.0.0.1:{server.server_port}/", timeout=90000, wait_until="domcontentloaded")
    page.locator("#status").wait_for(state="detached", timeout=60000)
    page.wait_for_timeout(2250)
    page.screenshot(path="menu.png", timeout=60000)
    page.keyboard.press("Enter")
    page.wait_for_timeout(4000)
    page.screenshot(path="car.png", timeout=60000)
    page.keyboard.down("ArrowUp")
    page.wait_for_timeout(3500)
    page.screenshot(path="drive.png", timeout=60000)
    browser.close()
    server.shutdown()
