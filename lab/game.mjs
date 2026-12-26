import { track } from './track.mjs'
import { createDriver, tuning } from './driving.mjs'
import { controls } from './input.mjs'
import { createView } from './view.mjs'
import { createSound } from './sound.mjs'
import { createMetrics } from './metrics.mjs'

const el = id => document.getElementById(id)
const canvas = document.querySelector('canvas')
const view = createView(canvas,track,tuning.limit)
const driver = createDriver(track)
const sound = createSound()
const { state } = driver
let menu=true, lost=false, cars=1, snap=true, dirty=true
let seconds=0, previous=0, accumulator=0, noticeUntil=0
const active = () => !menu && !lost && !document.hidden &&
  !el('paused').open && !el('preferences').open && !el('performance').open
const { input, release } = controls({active,unlock:sound.unlock,reset:recover,toggle:pause})
const metrics = createMetrics(canvas, n=>{
  cars=n
  el('mode').textContent=n>1?' · '+n+' 车':' · 单车'
  suspend()
},'V0.0.2 · 欢乐草原')

function message(text,duration=1800) {
  el('notice').textContent=text
  noticeUntil=performance.now()+duration
}
function suspend() {
  release()
  sound.pause()
  metrics.pause()
  previous=0
  accumulator=0
  dirty=true
}
function render(dt) {
  view.draw(driver,cars,seconds,dt,snap,menu)
  snap=false
  dirty=false
}
function start() {
  suspend()
  sound.unlock()
  menu=false
  el('menu').hidden=true
  el('hud').hidden=false
  if (el('paused').open) el('paused').close()
  metrics.reset()
  seconds=0
  driver.reset()
  snap=true
  message(innerHeight>innerWidth?'推荐横屏，双手更好控制':'欢乐草原 · 自由驾驶',2500)
}
function recover() {
  if (!active()) return
  suspend()
  driver.recover()
  snap=true
  message('已安全复位')
}
function pause() {
  if (menu || el('preferences').open || el('performance').open) return
  suspend()
  if (el('paused').open) {
    sound.unlock()
    el('paused').close()
  } else el('paused').showModal()
}
function settings() {
  suspend()
  el('preferences').showModal()
  el('preferences').scrollTop=0
}
function volume() {
  const level=Number(el('volume').value)
  el('level').textContent=level+'%'
  sound.setVolume(el('mute').checked?0:level/100)
}
volume()
el('volume').oninput=volume
el('mute').onchange=volume
el('settings').onclick=el('adjust').onclick=settings
el('closeSettings').onclick=()=>el('preferences').close()
el('start').onclick=el('restart').onclick=start
el('pause').onclick=el('resume').onclick=pause
el('reset').onclick=recover
el('home').onclick=()=>{
  suspend()
  el('paused').close()
  menu=true
  el('hud').hidden=true
  el('menu').hidden=false
}
el('meter').addEventListener('click', suspend)
// The close event is queued. Input is already released on open, so don't
// discard new keys pressed between dismissal and the next frame.
for(const id of ['paused','performance','preferences']) el(id).addEventListener('close',()=>{previous=0})

const root=document.documentElement
const full=el('fullscreen')
const request=root.requestFullscreen || root.webkitRequestFullscreen
const exit=document.exitFullscreen || document.webkitExitFullscreen
const isFull=()=>document.fullscreenElement || document.webkitFullscreenElement
full.hidden=!request || !exit || (document.fullscreenEnabled===false && !document.webkitFullscreenEnabled)
full.onclick=async()=>{
  try {
    if(isFull()) await exit.call(document)
    else await request.call(root)
  } catch {message('当前浏览器请手动横屏')}
}
function resize() {
  suspend()
  view.resize()
  full.setAttribute('aria-label',isFull()?'退出全屏':'全屏')
}
window.addEventListener('resize',resize)
for (const type of ['orientationchange','pageshow','pagehide','blur']) window.addEventListener(type,suspend)
document.addEventListener('visibilitychange',suspend)
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault()
  lost=true
  suspend()
  message('图形中断，等待恢复',Infinity)
})
canvas.addEventListener('webglcontextrestored',()=>{
  lost=false
  resize()
  snap=true
  message('已恢复')
})

let lastMenuFrame=-Infinity
function frame(now) {
  const dt=previous?Math.min(.15,Math.max(0,(now-previous)/1000)):0
  previous=now
  if (!lost && !document.hidden) {
    if (active()) {
      metrics.frame(now)
      accumulator+=dt
      let impact=0, landing=0
      while (accumulator>=tuning.dt) {
        driver.step(input)
        accumulator-=tuning.dt
        seconds+=tuning.dt
        impact=Math.max(impact,state.impact)
        landing=Math.max(landing,state.landing)
        if (state.rescue) {
          release()
          snap=true
          message(state.rescue+' · 已回到赛道')
          break
        }
      }
      if (document.hasFocus()) sound.update({...input,speed:state.speed,grounded:state.grounded,impact,landing})
      render(dt)
      el('speed').textContent=Math.round(Math.abs(state.speed)*3.6)
      el('gear').textContent=state.speed<-.2?'R':''
      document.querySelector('.game .bar i').style.width=Math.min(100,Math.abs(state.speed)*100/tuning.limit)+'%'
      if(now>noticeUntil) el('notice').textContent=state.grass?'草地减速':''
    } else {
      if(menu && now-lastMenuFrame>65) {
        seconds=now/1000
        lastMenuFrame=now
        dirty=true
      }
      if(dirty) render(0)
    }
  }
  requestAnimationFrame(frame)
}
// Test harness may register a snapshot reader. No setter, model reference or telemetry.
window.__WK_TEST__?.(()=>{
  const {position:p,quaternion:q}=driver.body
  return {x:p.x,y:p.y,z:p.z,yaw:Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.y*q.y+q.x*q.x)),
    ...state,...input,cars,seconds,paused:!active()}
})
render(0)
el('loading').hidden=true
el('start').disabled=false
requestAnimationFrame(frame)
