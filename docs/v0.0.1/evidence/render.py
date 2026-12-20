"""Local WebGL2 comparison. Run from an isolated npm directory, see ../renderers.md."""
import gzip
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from importlib.metadata import version

from playwright.sync_api import sync_playwright

lab = Path(__file__).resolve().parents[3] / 'lab' / 'node_modules'
modules = Path.cwd() / 'node_modules'
browser = os.environ.get('CHROMIUM') or shutil.which('chromium')
bundler = lab / '.bin' / ('esbuild.cmd' if os.name == 'nt' else 'esbuild')

scenes = {
    'three': """
import { WebGLRenderer, Scene, PerspectiveCamera, BoxGeometry, MeshBasicMaterial, Mesh } from 'three';
async function setup(canvas, gl, points) {
  const renderer = new WebGLRenderer({ canvas, context: gl });
  const scene = new Scene();
  const camera = new PerspectiveCamera(60, canvas.width/canvas.height, 0.1, 100);
  camera.position.z = 6;
  const box = new BoxGeometry(1,1,1);
  const material = new MeshBasicMaterial({ color: 0xff0000 });
  const cubes = points.map(([x,y]) => {
    const mesh = new Mesh(box, material);
    mesh.position.set(x,y,0);
    scene.add(mesh);
    return mesh;
  });
  return { cubes, render: () => renderer.render(scene, camera) };
}
""",
    'babylon': """
import { Engine } from '@babylonjs/core/Engines/engine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
async function setup(canvas, gl, points) {
  const engine = new Engine(gl, false);
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0,0,0,1);
  const camera = new FreeCamera('cam', new Vector3(0,0,-6), scene);
  camera.fov = Math.PI/3;
  camera.minZ = 0.1;
  camera.maxZ = 100;
  const material = new StandardMaterial('m', scene);
  material.disableLighting = true;
  material.emissiveColor = new Color3(1,0,0);
  const box = CreateBox('box',{ size: 1 }, scene);
  box.material = material;
  const cubes = points.map(([x,y],i) => {
    const mesh = i ? box.clone('box'+i) : box;
    mesh.position.set(x,y,0);
    return mesh;
  });
  await scene.whenReadyAsync();
  return { cubes, render: () => { engine.beginFrame(); scene.render(); engine.endFrame(); } };
}
"""
}
measure = """
window.measure = async () => {
  const canvas = document.querySelector('canvas');
  const gl = canvas.getContext('webgl2', { antialias:false, alpha:false });
  if (!gl) throw Error('WebGL2 unavailable');
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  const points = Array.from({length:15}, (_,i) => [(i%5-2)*1.75,(Math.floor(i/5)-1)*1.75]);
  let triangles = 0, calls = 0;
  const original = gl.drawElements.bind(gl);
  gl.drawElements = (...args) => {
    if (args[0] === gl.TRIANGLES) { calls++; triangles += args[1]/3; }
    original(...args);
  };
  const { cubes, render } = await setup(canvas, gl, points);
  const times = [];
  for (let i=0; i<81; i++) {
    const now = await new Promise(requestAnimationFrame);
    if (i>=20) times.push(now);
    for (const cube of cubes) cube.rotation.y = i * 0.03;
    triangles = calls = 0;
    render();
    if (i>=20 && (triangles!==180 || calls!==15)) throw Error(JSON.stringify({i,calls,triangles}));
  }
  function pixel(x,y) {
    const rgba = new Uint8Array(4);
    gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
    return Array.from(rgba);
  }
  const center = pixel(320,180), corner = pixel(1,1);
  if (center[0]<200 || corner[0]>10 || gl.getError()!==gl.NO_ERROR) throw Error('pixel/GL validation failed');
  const ms = times.slice(1).map((t,i) => +(t-times[i]).toFixed(2));
  const sorted = [...ms].sort((a,b)=>a-b);
  return { renderer, calls, triangles, center, corner, frames:ms.length,
    fps:+(60000/(times.at(-1)-times[0])).toFixed(2), median_ms:sorted[29], p95_ms:sorted[56], ms };
};
"""

def package_version(path):
    return json.loads((path / "package.json").read_text())["version"]


def build(source):
    env = dict(os.environ, NODE_PATH=str(lab))
    return subprocess.run([str(bundler), '--minify', '--bundle', '--platform=browser',
                           '--target=es2022', '--legal-comments=inline'],
                          env=env, input=source.encode(), stdout=subprocess.PIPE, check=True).stdout


def main():
    sources = {name: build(scene + measure) for name, scene in scenes.items()}
    with sync_playwright() as playwright:
        chrome = playwright.chromium.launch(executable_path=browser, headless=True)
        print(json.dumps(dict(utc=datetime.now(timezone.utc).isoformat(),
                              python=sys.version.split()[0], playwright=version('playwright'),
                              chromium=chrome.version, three=package_version(lab / 'three'),
                              babylon=package_version(modules / '@babylonjs' / 'core'),
                              esbuild=package_version(lab / 'esbuild'))))
        for name in ('three', 'babylon', 'babylon', 'three'):
            code = sources[name]
            page = chrome.new_page(viewport={'width':640, 'height':360})
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.set_content('<body style="margin:0"><canvas width="640" height="360"></canvas>')
            page.add_script_tag(content=code.decode())
            result = page.evaluate('''Promise.race([window.measure(),new Promise((_,reject) =>
                                    setTimeout(()=>reject(Error("timeout")),60000))])''')
            if errors:
                raise RuntimeError(errors)
            print(json.dumps(dict(scene=name, bytes=len(code), gzip9=len(gzip.compress(code)), **result)),
                  flush=True)
            page.close()
        chrome.close()


if __name__ == '__main__':
    main()
