import os, json, shutil
from pathlib import Path
from threading import Thread
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
www=root/'www'
www.mkdir(exist_ok=True)
if not (www/'Wonder-Kart').exists():(www/'Wonder-Kart').symlink_to(root/'pages',target_is_directory=True)
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(www)))
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/Wonder-Kart/'
errors=[]
binary=Path(os.getenv('CHROMIUM',root/'browserpkg/chromium'))
env=os.environ|{'LD_LIBRARY_PATH':str(binary.parent),'FONTCONFIG_PATH':'/etc/fonts','XDG_CACHE_HOME':str(root/'fontcache')}
def check_controls(page,selector):
    r=page.evaluate("""selector=>{let v=visualViewport;return [...document.querySelectorAll(selector)].filter(b=>b.offsetWidth&&b.offsetHeight).map(b=>{let r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return [b.id||b.dataset.act,Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height),r.x>=v.offsetLeft-1 && r.y>=v.offsetTop-1 && r.right<=v.offsetLeft+v.width+1 && r.bottom<=v.offsetTop+v.height+1 && b.contains(hit)]})}""",selector)
    print(r,flush=True)
    assert all(x[-1] for x in r),r
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path=str(binary),args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],env=env)
    page=b.new_page(viewport={'width':390,'height':674},is_mobile=True,has_touch=True,device_scale_factor=1,accept_downloads=True)
    page.set_default_timeout(30000)
    page.on('pageerror',lambda e:errors.append(str(e)))
    # Emulate the iOS document fullscreen limitation, not iOS itself.
    page.add_init_script("""Object.defineProperty(document,'fullscreenEnabled',{value:false});Object.defineProperty(document,'webkitFullscreenEnabled',{value:false});Object.defineProperty(navigator,'standalone',{value:false});localStorage.setItem('wonder-kart.collection.v1',JSON.stringify({coins:1234,owned:[],paid:[],look:{}}));""")
    page.goto(url,wait_until='domcontentloaded')
    page.wait_for_function("!document.querySelector('#race').disabled")
    print('PORTRAIT',page.title(),flush=True)
    check_controls(page,'#menu .topTools button,#menu .launchActions button,#menu #route')
    page.screenshot(path=str(root/'portrait.png'))
    page.locator('#menuFull').click()
    print('fullscreen fallback',page.evaluate('({full:!!document.fullscreenElement,help:document.querySelector("#fullHelp").open})'),flush=True)
    page.locator('#fullHelp').wait_for(state='visible')
    with page.expect_download() as dl:page.locator('#fullHelpExport').click()
    backup=root/'synthetic-save.json';dl.value.save_as(str(backup))
    assert json.loads(backup.read_text())['wallet']['coins']==1234
    page.locator('#fullHelpClose').click()
    page.locator('#race').click()
    page.locator('#go').click()
    page.wait_for_function("!document.querySelector('#hud').hidden")
    check_controls(page,'#hud .tools button,#hud .pads button,#meter')
    page.screenshot(path=str(root/'portrait-race.png'))
    page.keyboard.down('ArrowUp')
    assert page.locator('[data-act=drive]').evaluate("e=>e.classList.contains('on')")
    page.set_viewport_size({'width':844,'height':302})
    page.wait_for_function("getComputedStyle(document.documentElement).getPropertyValue('--wk-width').trim()==='844px'")
    check_controls(page,'#hud .tools button,#hud .pads button,#meter')
    assert not page.locator('[data-act=drive]').evaluate("e=>e.classList.contains('on')")
    page.keyboard.up('ArrowUp')
    page.screenshot(path=str(root/'landscape-race.png'))
    page.locator('#pause').click()
    page.locator('#adjust').click()
    page.locator('#preferences').wait_for(state='visible')
    assert page.locator('#preferences').bounding_box()['height']<302
    page.locator('#closeSettings').click()
    page.locator('#resume').click()
    page.set_viewport_size({'width':390,'height':674})
    page.wait_for_function("getComputedStyle(document.documentElement).getPropertyValue('--wk-width').trim()==='390px'")
    check_controls(page,'#hud .tools button,#hud .pads button,#meter')
    assert page.evaluate("JSON.parse(localStorage.getItem('wonder-kart.collection.v1')).coins")==1234
    assert not errors, errors
    print('PASS simulated portrait/landscape rotation, menu and racing hit targets, settings scroll, export and preserved balance; no page errors',flush=True)
    page.close()
    # Separate simulated standalone storage context, no browser fullscreen prompt.
    s=b.new_page(viewport={'width':844,'height':390},is_mobile=True,has_touch=True,device_scale_factor=1)
    s.add_init_script("Object.defineProperty(navigator,'standalone',{value:true});")
    s.goto(url,wait_until='domcontentloaded')
    s.wait_for_function("!document.querySelector('#race').disabled")
    assert s.locator('#menuFull').is_hidden()
    s.locator('#settings').click()
    s.locator('#importSave').set_input_files(str(backup))
    s.locator('#reviewSave').wait_for(state='visible')
    assert '1234 金币' in s.locator('#summary').inner_text()
    s.locator('#confirmSave').click()
    s.wait_for_function("!document.querySelector('#race').disabled && JSON.parse(localStorage.getItem('wonder-kart.collection.v1'))?.coins===1234")
    print('PASS simulated standalone mode and separate-context import',flush=True)
    b.close()
finally:server.shutdown()
