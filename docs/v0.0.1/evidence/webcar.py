"""Build and drive the upstream demo locally. Requires lab/npm ci and Playwright."""
import hashlib
import json
import math
import os
import shutil
import subprocess
import tarfile
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

COMMIT = "8b147715d5f7ec69da2211611daa236d80e88933"
ESBUILD = Path(__file__).resolve().parents[3] / "lab/node_modules/.bin/esbuild"


def build(work):
    url = f"https://codeload.github.com/pmndrs/cannon-es/tar.gz/{COMMIT}"
    archive = work / "source.tgz"
    subprocess.run(["curl", "-fsSL", url, "-o", archive], check=True)
    print(url, hashlib.sha256(archive.read_bytes()).hexdigest())
    with tarfile.open(archive) as tar:
        tar.extractall(work, filter="data")
    root = work / f"cannon-es-{COMMIT}"
    # Rebuild core from TS. Use the same versions as the demo's UNPKG imports.
    subprocess.run([ESBUILD, "src/cannon-es.ts", "--bundle", "--format=esm",
                    "--outfile=dist/cannon-es.js"], cwd=root, check=True)
    print("Core ESM bytes:", (root / "dist/cannon-es.js").stat().st_size)
    subprocess.run(["npm", "install", "--ignore-scripts", "--no-audit", "--no-fund",
                    "--prefix", str(work), "three@0.122.0", "dat.gui@0.7.7"], check=True)
    for name in ("Demo.js", "three-conversion-utils.js"):
        path = root / "examples/js" / name
        src = path.read_text().replace("https://unpkg.com/three@0.122.0/", "/node_modules/three/")
        path.write_text(src.replace("https://unpkg.com/dat.gui@0.7.7/", "/node_modules/dat.gui/"))
    page = root / "examples/raycast_vehicle.html"
    marker = "vehicle.addToWorld(world)"
    assert page.read_text().count(marker) == 1
    # Expose references only for observing the demo, no simulation changes.
    page.write_text(page.read_text().replace(marker, marker + ";window.probe={demo,vehicle,world}"))
    return page.relative_to(work).as_posix()


def drive(browser, url):
    page = browser.new_page(viewport={"width": 640, "height": 400})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    assert page.goto(url).status == 200

    def sample(label, step):
        page.wait_for_function("n => window.probe?.world.stepnumber >= n", arg=step)
        values = page.evaluate("""() => {
            const {demo, vehicle, world} = probe
            const wheels = vehicle.wheelInfos
            const renderer = demo.renderer
            return {step:world.stepnumber, webgl:renderer.getContext().getParameter(7938),
                triangles:renderer.info.render.triangles, touching:vehicle.numWheelsOnGround,
                position:vehicle.chassisBody.position.toArray(), speed:vehicle.chassisBody.velocity.length(),
                engine:wheels[2].engineForce, steering:wheels[0].steering, brake:wheels[0].brake}
        }""")
        print(label, json.dumps(values))
        assert values["triangles"] > 0 and all(map(math.isfinite, values["position"]))
        return values

    start = sample("settle", 100)
    page.keyboard.down("w")
    moving = sample("drive", start["step"] + 70)
    assert moving["engine"] < 0 and moving["speed"] > 2
    assert math.dist(moving["position"], start["position"]) > 1
    page.keyboard.down("a")
    turning = sample("turn", moving["step"] + 20)
    assert turning["steering"] > 0
    page.keyboard.up("a")
    page.keyboard.up("w")
    page.keyboard.down("b")
    brake = sample("brake", turning["step"] + 50)
    assert brake["brake"] > 0 and brake["engine"] == brake["steering"] == 0
    page.keyboard.up("b")
    released = sample("release", brake["step"] + 3)
    assert released["brake"] == 0 and not errors, errors
    print("PASS: web rendering, motion and keyboard controls, no page errors")


if __name__ == "__main__":
    with TemporaryDirectory(dir=Path.cwd()) as temp:
        route = build(Path(temp))
        handler = partial(SimpleHTTPRequestHandler, directory=temp)
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            try:
                chromium = os.getenv("CHROMIUM") or shutil.which("chromium")
                browser = pw.chromium.launch(executable_path=chromium)
                print("Chromium", browser.version)
                drive(browser, f"http://127.0.0.1:{server.server_port}/{route}")
                browser.close()
            finally:
                server.shutdown()
