"""Smoke test the static candidate only, using disposable storage on localhost."""
from playwright.sync_api import sync_playwright
import json
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--enable-unsafe-swiftshader','--no-sandbox'])
    p=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=.43)
    p.set_default_timeout(25000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.add_init_script("""window.__WK_TEST__=fn=>window.kart=fn
    if(!localStorage.getItem('wonder-kart.collection.v1'))
      localStorage.setItem('wonder-kart.collection.v1',JSON.stringify({coins:2600,owned:['body:3'],paid:['old'],look:{body:3,color:2,character:1}}))""")
    def snap(name):
        p.screenshot(path='/tmp/9'+name+'.jpg',scale='css')
        print(name,errors,p.evaluate("""()=>[...document.querySelectorAll('dialog[open]')].map(d=>[d.id,d.scrollWidth-d.clientWidth,d.scrollHeight-d.clientHeight])"""))
    def click(s):
        p.locator(s).evaluate('b=>b.click()')
    p.goto('http://127.0.0.1:8129/')
    p.wait_for_function("!!window.kart")
    click('#shop')
    click('[data-product=body-10]')
    click('#wish')
    assert '3900' in p.inner_text('#shopStatus')
    snap('store')
    p.reload()
    p.wait_for_function("!!window.kart")
    click('#shop')
    click('#findWish')
    assert '赤焰沙暴' in p.inner_text('#productName')
    click('[data-product=body-9]')
    click('#wish')
    click('#purchase')
    click('#pay')
    p.wait_for_selector('#confirmOrder',state='hidden')
    assert p.is_hidden('#findWish')
    print(p.evaluate("localStorage.getItem('wonder-kart.collection.v1')"))
    assert p.evaluate("kart().choice.body===3 && JSON.parse(localStorage.getItem('wonder-kart.collection.v1')).coins===100")
    click('#closeStore')
    click('#race')
    assert p.locator('#raceRoutes small').count()==6
    click('#raceRoutes [data-course=oasis]')
    p.select_option('#opponents','0')
    p.select_option('#assist','child')
    snap('pick')
    p.set_viewport_size(dict(width=844,height=390))
    snap('wide')
    click('#go')
    p.wait_for_function("kart().race?.phase==='racing'",timeout=35000)
    assert p.inner_text('#lap')=='剩余3圈'
    snap('drive')
    p.set_viewport_size(dict(width=390,height=844))
    p.wait_for_function("kart().s>95",timeout=30000)
    snap('jump')
    p.wait_for_function("kart().cue==='trick'",timeout=25000)
    assert not errors
    print('PASS',p.evaluate('[kart().track,kart().s,kart().cue,kart().race.elapsed]'))
    b.close()
