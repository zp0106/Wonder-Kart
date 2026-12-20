"""Run in the built Kart Royale checkout. No external calls from the page."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
import os
import shutil
import sys

step = '--step' in sys.argv

with ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="dist")) as http, sync_playwright() as pw:
    Thread(target=http.serve_forever, daemon=True).start()
    origin = f"http://127.0.0.1:{http.server_port}"
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 480, "height": 300})
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(origin+"/") else route.abort())
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    print("Chromium", browser.version)
    try:
        assert page.goto(origin + "/?quality=low&scale=0.5").status == 200
        if step:
            page.wait_for_function("window.__ctx?.race?.player != null", timeout=40000, polling=250)
        else:
            page.wait_for_function("window.__gameReady === true", timeout=90000)
        probe = """() => {
            const r = window.__ctx.race
            return {state:r.state, cars:r.karts.length, speed:r.player.velocity.length(),
                    xyz:r.player.position.toArray(),frame:window.__ctx.renderer.info.render.frame}
        }"""
        if step:
            probe = probe.replace("window.__ctx.renderer.info.render.frame", "window.__ctx.frame,ready:window.__gameReady")
        print(page.title(), "ready", page.evaluate(probe))
        page.evaluate("() => {const r = window.__ctx.race; r.autoDrive = true; r.start()}")
        print("start", page.evaluate(probe))
        if step:
            page.evaluate("""() => {
                const ctx = window.__ctx
                for(let i=0; i<300; i++) ctx.race.update(ctx,1/60)
            }""")
        else:
            page.wait_for_function("__ctx.race.state === 2 && __ctx.race.player.velocity.length() > 2", timeout=75000)
        race = page.evaluate(probe)
        print("race", race)
        assert race["cars"] > 1 and race["state"] == 2 and race["speed"] > 0 and not errors
    finally:
        print("errors", errors[:5])
        browser.close()
        http.shutdown()
