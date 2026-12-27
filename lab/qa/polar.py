"""Local production bundle. Advance RAF between captures, never mutate kart data."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
out=Path('../docs/v1.1')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--enable-unsafe-swiftshader','--no-sandbox'])
 for route in sys.argv[1:]:
  p=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=.45)
  p.on('pageerror',lambda e:print('ERROR',e))
  p.add_init_script("""window.__WK_TEST__=fn=>window.kart=fn
  window.logs=[]
  for(const [cls,key] of [[AudioBufferSourceNode,'start'],[OscillatorNode,'start']]){
   const base=cls.prototype[key]
   cls.prototype[key]=function(...args){
    if(this.type==='sawtooth'||this.loopEnd>10)logs.push([this.type,this.loopEnd,this.buffer?.duration,this.context.state])
    return base.apply(this,args)
   }
  }
  const real=requestAnimationFrame
  window.requestAnimationFrame=fn=>{if(window.kart&&!window.frameFn){window.frameFn=fn}
    if(fn!==window.frameFn)return real(fn)
    if(!window.sim)window.sim=performance.now()}
  for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
    const base=WebGL2RenderingContext.prototype[name]
    WebGL2RenderingContext.prototype[name]=function(...a){if(!window.skip)return base.apply(this,a)}
  }
  window.step=(s,lap)=>{
    window.skip=true
    for(let i=0;i<1350;i++){
      const k=kart()
      if(k.race.rows[0][1]>=lap && k.s>=s)break
      frameFn(sim+=150)
    }
    window.skip=false
    frameFn(sim+=17)
    return [kart().s,kart().y,kart().speed,kart().race.rows,document.querySelector('#crossing').textContent,logs]
  }
  if(!localStorage.getItem('wonder-kart.collection.v1')) localStorage.setItem('wonder-kart.collection.v1',JSON.stringify({coins:5100,owned:['plate:3','body:14','character:13','outfit:10','skin:10'],paid:['old'],look:{plate:3,body:14,character:13,outfit:10,skin:10}}))""")
  def snap(name):
    if name in ['two','last','finish']:
      p.evaluate('''()=>{const a=document.querySelector('#crossing').getAnimations()[0];a.pause();a.currentTime=500}''')
    p.wait_for_timeout(215)
    p.screenshot(path=str(out/(name+'.jpg')),quality=88,scale='css')
  def click(s):p.locator(s).evaluate('b=>b.click()')
  p.goto('http://127.0.0.1:8141/')
  p.wait_for_function('window.wkBoot?.ready')
  if route=='falls':
    click('#shop')
    for tab,key,idx in [('character','character',12),('character','character',13),('plate','plate',3),('skin','outfit',9),('skin','skin',10)]:
     click('[data-tab='+tab+']')
     selector='[data-product='+key+'-'+str(idx)+']'
     click(selector);p.locator(selector).scroll_into_view_if_needed()
     snap(key+str(idx))
    click('#closeStore')
  if route=='glacier':
    click('#shop');p.locator('[data-product=body-14]').scroll_into_view_if_needed();click('[data-product=body-14]');snap('shop');click('#closeStore')
    click('#settings')
    with p.expect_download() as dl:click('#exportSave')
    p.set_input_files('#importSave',dl.value.path())
    p.wait_for_selector('#reviewSave[open]');snap('restore')
    with p.expect_navigation():click('#confirmSave')
    p.wait_for_function('!!window.kart')
    print(p.evaluate("localStorage.getItem('wonder-kart.collection.v1')"))
  click('#race')
  click('#raceRoutes [data-course='+route+']')
  p.select_option('#opponents','0')
  p.select_option('#assist','child')
  snap('pick'+route)
  p.set_viewport_size(dict(width=844,height=390))
  snap('wide'+route)
  p.locator('#go').click()
  p.evaluate("()=>{window.skip=true; for(let i=0;i<24;i++)frameFn(sim+=150);window.skip=false}")
  assert p.evaluate("kart().race.phase==='racing'")
  p.evaluate('window.hold=true')
  p.wait_for_timeout(300)
  if route=='grass':
   for lap in range(2):
    print('cross',p.evaluate("step(0,3)"))
    assert p.is_visible('#results')
    if lap==0:
     p.tap('#retry')
     assert p.evaluate("kart().race.phase==='countdown'")
    else:
     p.tap('#resultHome')
     assert p.is_visible('#race')
   p.close()
   continue
  for s,lap,name in ([(103,0,'climb'),(395,0,'dive'),(449,0,'valley'),(690,0,'ramp'),(0,1,'two'),(0,2,'last'),(0,3,'finish')] if route=='oasis' else [(373,0,'bridge'),(570,0,'shelf'),(715,0,'falls')] if route=='falls' else [(140,0,'ice'),(520,0,'cave')]):
    print(name,p.evaluate('step(%d,%d)'%(s,lap)))
    snap(name)
    if name=='two':
      p.evaluate("document.querySelector('#crossing').getAnimations()[0].play()")
      p.wait_for_timeout(1600);print('opacity',p.locator('#crossing').evaluate('n=>getComputedStyle(n).opacity'));snap('after')
      p.set_viewport_size(dict(width=390,height=844))
  if route=='oasis':
   p.tap('#retry')
   assert p.evaluate("kart().race.phase==='countdown'")
   print('retry',p.evaluate("kart().race.phase"))
   print("rematch",p.evaluate("step(0,3)"))
   p.tap('#resultHome')
   assert p.is_visible('#race')
   print('result home',p.is_visible('#race'))
  p.close()
