"""Isolated browser verification of the four real MP3s and in-game audio controls.
Run python3 -Bu music_test.py in lab. No network, gameplay or physical microphone.
"""
from datetime import datetime, timezone
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from playwright.sync_api import sync_playwright

PAGE = """<!doctype html><body class="game"><button>Unlock</button><input id="volume" type="range">
<input type="checkbox" id="mute"><div id="notice"></div></body>"""
SCRIPT = """
import {createSound} from './sound.mjs'
import {createAudioUI} from './music.mjs'
const heard=[]
const connect=AudioBufferSourceNode.prototype.connect
const levels=new WeakMap()
AudioBufferSourceNode.prototype.connect=function(destination,...args) {
  if(destination instanceof GainNode) levels.set(this,destination.gain)
  return connect.call(this,destination,...args)
}
const start=AudioBufferSourceNode.prototype.start
AudioBufferSourceNode.prototype.start=function(...args) {
  if(this.loop && this.buffer.duration>5) {
    const tap=this.context.createAnalyser()
    this.connect(tap)
    const samples=new Float32Array(tap.fftSize)
    heard.push({level:levels.get(this),loop:this.loopEnd-this.loopStart, duration:this.buffer.duration,
      peak() {tap.getFloatTimeDomainData(samples);return Math.max(...samples)},
      ended:false})
    const entry=heard.at(-1)
    this.addEventListener('ended',()=>{entry.ended=true})
  }
  return start.apply(this,args)
}
const sound=createSound(),ui=createAudioUI(sound)
window.audit={sound,ui,heard}
const volume=document.getElementById('volume')
volume.oninput=()=>sound.setVolume(volume.value/100)
"""
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    out=Path(tmp)/'audio.js'
    subprocess.run(['node_modules/.bin/esbuild','--loader:.mp3=dataurl','--bundle',
                    '--log-level=error','--outfile='+str(out)],input=SCRIPT,text=True,check=True)
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
    page=browser.new_page(viewport={'width':844,'height':390},has_touch=True,is_mobile=True)
    page.set_default_timeout(8000)
    errors=[]
    page.on('pageerror',lambda exc:errors.append(str(exc)))
    page.set_content(PAGE)
    page.add_script_tag(path=out)
    print(datetime.now(timezone.utc).isoformat(),'Chromium',browser.version,'cloud Web Audio fixture')
    assert page.evaluate('!audit.sound.context()')
    page.locator('button').tap()
    for i,seconds in enumerate([16,21]):
        if i:
            page.evaluate("audit.ui.scene('race')")
        page.wait_for_function('(i)=>audit.heard[i]?.peak()>.01',arg=i)
        loop,duration=page.evaluate('(i)=>[audit.heard[i].loop,audit.heard[i].duration]',i)
        assert abs(loop-seconds)<.0001 and duration>loop+.12
        print('PASS decoded MP3 with nonzero waveform, loop length',loop,'buffer seconds',duration)
    page.wait_for_function("audit.heard[0].ended")
    page.evaluate("audit.sound.update({drive:true})")
    page.locator('#musicVolume').press('Home')
    assert page.locator('#musicLevel').inner_text()=='0%'
    assert page.locator('#volume').input_value()=='50'
    page.wait_for_function('audit.heard[1].level.value<.001')
    page.locator('#musicVolume').press('End')
    page.locator('#volume').press('Home')
    assert page.locator('#musicVolume').input_value()=='100'
    page.wait_for_function('audit.heard[1].level.value>.99')
    page.locator('#mute').check()
    page.wait_for_function('audit.heard[1].level.value<.001')
    page.locator('#mute').uncheck()
    page.wait_for_function('audit.heard[1].level.value>.99')
    page.locator('#volume').press('End')
    page.evaluate("audit.ui.event('warning');audit.ui.event('landed')")
    assert page.locator('#wkFeedback').get_attribute('data-type')=='warning'
    for cue in ['block','hit','slip','landed']:
        page.evaluate('(k)=>audit.ui.event(k)',cue)
        assert page.locator('#wkFeedback').is_visible()
        assert page.locator('#wkFeedback').get_attribute('data-type')==cue
    labels=set()
    for item in ['rocket','water','ice','banana','tornado','cloud']:
        page.evaluate("item=>audit.ui.event(item==='banana'?'slip':'hit',item)",item)
        labels.add(page.locator('#wkFeedback').inner_text())
    assert len(labels)==6
    for cue in ['landed','deflected']:
        page.evaluate("cue=>audit.ui.event(cue,'rocket','⚓<i>小水手</i>')",cue)
        assert '<i>小水手</i>' in page.locator('#wkFeedback').inner_text()
        assert not page.locator('#wkFeedback i').count()
        assert page.locator('#wkFeedback').get_attribute('data-type')==cue
    print('PASS six distinct hit labels, attack and deflection with literal nickname')
    page.evaluate("audit.ui.scene('paused')")
    page.wait_for_function("audit.heard[1].ended")
    assert page.locator('#wkFeedback').is_hidden()
    page.evaluate("audit.ui.scene('coast')")
    page.wait_for_function("audit.heard.length===3 && audit.heard[2].peak()>.01")
    assert abs(page.evaluate("audit.heard[2].loop")-25.6)<.0001
    page.evaluate("audit.ui.scene('coast')")
    assert page.evaluate("audit.heard.length") == 3
    print("PASS coast loop 25.6s and same theme does not restart")
    page.evaluate("audit.ui.scene('desert')")
    page.wait_for_function("audit.heard.length===4 && audit.heard[3].peak()>.01")
    assert abs(page.evaluate("audit.heard[3].loop")-64.0)<.0001
    assert page.evaluate("audit.heard[3].duration")>64.12
    page.evaluate("audit.ui.scene('desert')")
    assert page.evaluate("audit.heard.length") == 4
    page.wait_for_function("audit.heard[2].ended")
    print("PASS distinct desert loop 64s and same theme does not restart")
    page.evaluate("audit.ui.scene('menu')")
    page.wait_for_function("audit.heard.length===5 && audit.heard[4].peak()>.01")
    assert not errors,errors
    print('PASS gesture, menu/race switch, independent sliders and mute gain, five feedback states, pause, return to menu')
    browser.close()
