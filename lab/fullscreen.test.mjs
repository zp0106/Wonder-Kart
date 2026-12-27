import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

test('uses installed web app metadata with an unversioned project-local start URL and no orientation lock',async()=>{
  const html=await readFile('index.html','utf8')
  assert.match(html,/rel="manifest" href="\.\/manifest\.webmanifest"/)
  assert.match(html,/name="apple-mobile-web-app-capable" content="yes"/)
  const manifest=JSON.parse(await readFile('manifest.webmanifest','utf8'))
  assert.equal(manifest.display,'standalone')
  assert.equal(manifest.start_url,'./')
  assert.equal(manifest.scope,'./')
  assert.equal(manifest.orientation,'any')
  for(const i of manifest.icons) assert.ok((await readFile(i.src)).length>0)
})

test('uses current visual viewport rather than a larger layout viewport, in either orientation',async()=>{
  const {viewportSize}=await import('./fullscreen.mjs')
  const win={innerWidth:390,innerHeight:844,visualViewport:{width:390,height:674,offsetTop:0,offsetLeft:0,scale:1}}
  assert.deepEqual(viewportSize(win),{width:390,height:674,x:0,y:0})
  Object.assign(win,{innerWidth:844,innerHeight:390,visualViewport:{width:844,height:302,offsetTop:22,offsetLeft:0,scale:1}})
  assert.deepEqual(viewportSize(win),{width:844,height:302,x:0,y:22})
  win.visualViewport=null
  assert.deepEqual(viewportSize(win),{width:844,height:390,x:0,y:0})
})

test('standalone display never asks for fullscreen; iOS browser has safe fallback',async()=>{
  const {displayMode}=await import('./fullscreen.mjs')
  assert.equal(displayMode({standalone:true,canFullscreen:false}),'standalone')
  assert.equal(displayMode({standalone:false,canFullscreen:true}),'native')
  assert.equal(displayMode({standalone:false,canFullscreen:false}),'install')
})
