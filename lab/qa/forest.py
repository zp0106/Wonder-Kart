"""Local production bundle. Advance RAF between captures, never mutate kart data."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
out=Path('../docs/v1.2')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--enable-unsafe-swiftshader','--no-sandbox'])
 for route in sys.argv[1:]:
  right=route=='upper'
  if right:route='forest'
  p=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=.8)
  p.on('pageerror',lambda e:print('ERROR',e))
  p.add_init_script("""window.__WK_TEST__=fn=>window.kart=fn
  window.logs=[]
  const connect=AudioBufferSourceNode.prototype.connect
  AudioBufferSourceNode.prototype.connect=function(dest,...args){
   if(this.loop && this.loopEnd>8 && this.loopEnd<9)window.woods={source:this,volume:dest.gain}
   return connect.call(this,dest,...args)
  }
  for(const [cls,key] of [[AudioBufferSourceNode,'start'],[OscillatorNode,'start']]){
   const base=cls.prototype[key]
   cls.prototype[key]=function(...args){
    if(this.type==='sawtooth'||this.loopEnd>7)logs.push([this.type,this.loopEnd,this.buffer?.duration,this.context.state])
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
  if(!localStorage.getItem('wonder-kart.collection.v1')) localStorage.setItem('wonder-kart.collection.v1',JSON.stringify({coins:5100,owned:['plate:5','body:15','character:14','outfit:11','skin:11'],paid:['old'],look:{plate:5,body:15,character:14,outfit:11,skin:11}}))""")
  if right:p.add_init_script("localStorage.setItem('wonder-kart.collection.v1',JSON.stringify({coins:3100,owned:['plate:6','body:16','character:15','outfit:12','skin:12'],paid:['old'],look:{plate:6,body:16,character:15,outfit:12,skin:12}}))")
  def snap(name):
    if name in ['two','last','finish']:
      p.evaluate('''()=>{const a=document.querySelector('#crossing').getAnimations()[0];a.pause();a.currentTime=500}''')
    p.wait_for_timeout(215)
    p.screenshot(path=str(out/(name+'.jpg')),quality=88,scale='css')
  def click(s):p.locator(s).evaluate('b=>b.click()')
  p.goto('http://127.0.0.1:8142/')
  p.wait_for_function('window.wkBoot?.ready')
  if route=='forest' and not right:
   click('#shop')
   for tab,key,idx in [('character','character',15),('plate','plate',6),('body','body',16)]:
    click('[data-tab='+tab+']')
    selector='[data-product='+key+'-'+str(idx)+']'
    click(selector);p.locator(selector).scroll_into_view_if_needed()
    snap(key+str(idx))
   click('#closeStore')
   click('#garage');p.locator('#plateZoom').scroll_into_view_if_needed();snap('garage');click('#garageDone')
  click('#race')
  click('#raceRoutes [data-course='+route+']')
  p.select_option('#opponents','0')
  p.select_option('#assist','child')
  if route=='forest':p.locator('[data-course=forest]').scroll_into_view_if_needed();snap('select')
  p.set_viewport_size(dict(width=844,height=390))
  p.locator('#go').click()
  p.evaluate("()=>{window.skip=true;for(let i=0;i<24;i++)frameFn(sim+=150);window.skip=false}")
  p.wait_for_timeout(300)
  print(route,p.evaluate('step(65,0)'))
  if right:
   p.wait_for_function('!!window.woods',polling=100)
   click('#mute')
   p.wait_for_timeout(250)
   muted=p.evaluate('woods.volume.value')
   click('#mute')
   p.evaluate("()=>{const s=document.querySelector('#musicVolume');s.value=48;s.dispatchEvent(new Event('input'))}")
   p.wait_for_timeout(250)
   level=p.evaluate('woods.volume.value')
   print('forest gain',muted,level)
   assert muted<.001 and abs(level-.48)<.002
   for start,points in [(85,[159,184]),(360,[445,505,570])]:
    p.evaluate('step(%s,0)'%start)
    p.keyboard.down('ArrowRight')
    p.evaluate("()=>{frameFn(sim+=116)}")
    p.keyboard.up('ArrowRight')
    for s in points:
     print(p.evaluate('step(%s,0)'%s),p.evaluate('[kart().upper,kart().airPath,kart().grounded]'))
     snap('upper'+str(s))
   p.close();continue
  snap(route)
  if route=='forest':
   for s in [120,405,478]:
    print(p.evaluate('step(%s,0)'%s));snap('forest'+str(s))
  p.close()
