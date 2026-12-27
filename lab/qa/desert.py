"""Run against a local lab/dist HTTP server on port 8141, fresh simulated storage."""
from playwright.sync_api import sync_playwright
import json
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--enable-unsafe-swiftshader','--no-sandbox'])
    p=browser.new_page(viewport={'width':390,'height':844}, device_scale_factor=.32,has_touch=True,is_mobile=True)
    p.set_default_timeout(20000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.add_init_script("""for(const method of ["drawElements","drawElementsInstanced","drawArrays","drawArraysInstanced","clear"])WebGL2RenderingContext.prototype[method]=function(){};window.__WK_TEST__=reader=>window.readKart=reader
    if(!localStorage.getItem('wonder-kart.collection.v1'))
      localStorage.setItem('wonder-kart.collection.v1',JSON.stringify({coins:16000,owned:['body:3'],paid:['old'],look:{body:3,color:2,character:1}}))""")
    p.goto('http://127.0.0.1:8141/')
    def size(w,h):
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(350)
        p.wait_for_timeout(100)
        print(w,h,errors)
    p.wait_for_function("!!window.readKart")
    for w,h in [(844,390),(1024,768),(390,844)]:
        size(w,h)
        for sel in ['#race','#family','#garage','#shop','#settings','#start']:
            assert p.locator(sel).evaluate('b=>{const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}')
    p.click('#settings')
    p.select_option('#orientation','landscape')
    p.click('#closeSettings')
    p.click('#shop')
    p.click('[data-product="body-14"]')
    p.click('#purchase')
    p.click('#pay')
    p.click('#closeStore')
    p.reload()
    p.wait_for_function("!!window.readKart")
    print(p.evaluate('readKart().choice'))
    assert p.evaluate('readKart().choice.body')==3 and p.input_value('#orientation')=='landscape'
    p.click('#garage')
    p.click('#bodies .pickerNext')
    p.click('[data-body="14"]')
    p.click('#garageDone')
    assert p.evaluate('readKart().choice.body')==14
    wallet=json.loads(p.evaluate("localStorage.getItem('wonder-kart.collection.v1')"))
    print(wallet)
    assert wallet['coins']==3500 and wallet['paid']==['old']
    p.click('#race')
    p.click('#raceRoutes [data-course=canyon]')
    p.select_option('#opponents','0')
    p.select_option('#assist','expert')
    p.click('#go')
    p.wait_for_function("readKart().race.phase==='racing'",timeout=60000)
    size(393,852)
    size(852,393)
    c=p.context.new_cdp_session(p)
    points=[]
    for key in ('left','drive','drift'):
        b=p.locator('[data-act='+key+']').bounding_box()
        points.append(dict(x=b['x']+b['width']/2,y=b['y']+b['height']/2))
    c.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=points))
    p.wait_for_function('readKart().drive && readKart().steer && readKart().drift')
    elapsed=p.evaluate('readKart().race.elapsed')
    size(768,1024)
    assert p.evaluate('!readKart().drive && !readKart().steer && !readKart().drift && readKart().race.elapsed>= '+str(elapsed))
    size(1180,820)
    assert not errors
    print('PASS',p.evaluate('[readKart().track,readKart().race.elapsed]'))
    browser.close()
