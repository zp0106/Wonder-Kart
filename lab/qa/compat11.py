from playwright.sync_api import sync_playwright
from pathlib import Path
out=Path('../docs/v1.1')
with sync_playwright() as pw:
 b=pw.webkit.launch()
 import sys
 for fault in [a for a in sys.argv[1:] if a!='--forest'] or ['normal','retry','api','module','shader']:
  p=b.new_page(viewport=dict(width=844,height=390),device_scale_factor=.5,has_touch=True,is_mobile=True)
  p.set_default_timeout(35000)
  p.on('pageerror',lambda e: print('error',e))
  p.add_init_script("""window.__WK_TEST__=fn=>window.kart=fn
    Element.prototype.setPointerCapture=()=>{throw Error('unsupported')}
    const fault='%s'
    if(fault==='api'||fault==='retry'){
     const ctx=HTMLCanvasElement.prototype.getContext
     HTMLCanvasElement.prototype.getContext=function(k,...a){
       if(k==='webgl2'&&(fault==='api'||!sessionStorage.getItem('wk.safe11')))return null
       return ctx.call(this,k,...a)
     }
     if(fault==='api')window.WebGL2RenderingContext=undefined
    }
    if(fault==='shader'){
     const proto=WebGL2RenderingContext.prototype, original=proto.getProgramParameter
     proto.getProgramParameter=function(p,k){return k===this.LINK_STATUS?false:original.call(this,p,k)}
    }"""%fault)
  if fault=='shader':p.add_init_script("sessionStorage.setItem('wk.safe11','1')")
  if fault=='module':p.route('**/wk-*.js',lambda r:r.abort())
  p.goto('http://127.0.0.1:8142/' if '--forest' in sys.argv else 'http://127.0.0.1:8141/')
  p.wait_for_function("window.wkBoot?.ready||!!document.querySelector('#bootError')")
  print(fault,p.evaluate("document.querySelector('#bootError textarea')?.value||[wkBoot.low,wkBoot.gl,wkBoot.ready]"))
  if (fault=='normal' or fault=='retry' and '--forest' in sys.argv) and p.evaluate('!!window.kart'):
   p.tap('#race')
   if '--forest' in sys.argv:p.locator('#raceRoutes [data-course=forest]').tap()
   p.select_option('#assist','expert');p.select_option('#opponents','0');p.tap('#go')
   p.wait_for_function("kart().race?.phase==='racing'")
   p.locator('[data-act=drive]').dispatch_event('pointerdown',dict(pointerId=9,button=0))
   p.wait_for_function("kart().speed>2")
   p.set_viewport_size(dict(width=390,height=844))
   p.wait_for_function('!kart().drive')
   p.tap('#reset');p.tap('#pause');p.tap('#resume');p.tap('#pause');p.tap('#home')
   print('expert capture denied, acceleration, rotation, reset, resume, menu',p.is_visible('#race'))
  p.close()
