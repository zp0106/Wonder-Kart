"""Static entry smoke, independent disposable browser context. One start per course."""
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader'])
 p=b.new_page(viewport=dict(width=768,height=480),device_scale_factor=.31)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script("""window.__WK_TEST__=fn=>window.kart=fn
 const real=requestAnimationFrame
 window.requestAnimationFrame=fn=>{if(!window.kart)return real(fn);window.step=fn}
 """)
 p.goto('http://127.0.0.1:8141/')
 p.wait_for_function('!!window.kart')
 for i,t in enumerate(['grass','ranch','bay','harbor','canyon','oasis','glacier','falls']):
  kind=['pure','solo','team'][i%3]
  mode=['child','expert','casual'][i%3]
  data=p.evaluate("""([t,kind,mode])=>{
    const el=id=>document.getElementById(id)
    el('race').click()
    document.querySelector('#raceRoutes [data-course='+t+']').click()
    document.querySelector('[data-kind='+kind+']').click()
    el('assist').value=mode
    el('opponents').value='1'
    el('teamSize').value='1'
    el('go').click()
    step(performance.now())
    const k=kart()
    el('pause').click()
    el('home').click()
    return [k.track,k.race.kind,k.race.phase,k.race.looks.length]
  }""",[t,kind,mode])
  print(mode,data,errors)
  assert data==[t,kind,'countdown',2] and not errors
 print('free',p.evaluate("()=>{document.querySelector('#start').click();step(performance.now());return [kart().race,document.querySelector('#raceHud').hidden]}"))
 assert not errors
 b.close()
