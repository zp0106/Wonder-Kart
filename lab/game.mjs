import { track } from './track.mjs'
import { createDriver, tuning } from './driving.mjs'
import { createRace, laps } from './race.mjs'
import { createGarage,raceOptions } from './garage.mjs'
import { createItemUI } from './item-ui.mjs'
import { itemRules } from './items.mjs'
import { assisted } from './pilot.mjs'
import { controls } from './input.mjs'
import { createView } from './view.mjs'
import { createSound } from './sound.mjs'
import { createMetrics } from './metrics.mjs'

const el = id => document.getElementById(id)
const canvas = document.querySelector('canvas')
const view = createView(canvas,track,tuning.limit)
const garage = createGarage(view)
const driver = createDriver(track)
const sound = createSound()
const { state } = driver
let race=null, config=null, command={}
let menu=true, lost=false, cars=1, snap=true, dirty=true
let seconds=0, previous=0, accumulator=0, noticeUntil=0
const active = () => !menu && !lost && !document.hidden &&
  !el('results').open && !el('paused').open && !el('preferences').open && !el('performance').open
function itemAction(name) {
  if(!active() || !race?.items || race.phase!=='racing') return
  sound.unlock()
  race.items[name]()
  itemUI(race)
}
const actions={use:()=>itemAction('use'),swap:()=>itemAction('swap')}
const itemUI=createItemUI(actions)
const { input, release } = controls({active,unlock:sound.unlock,reset:recover,toggle:pause,...actions})
const metrics = createMetrics(canvas, n=>{
  cars=n
  el('mode').textContent=n>1?' · '+n+' 车':' · 单车'
  suspend()
},'V0.0.4 · 欢乐草原')

function message(text,duration=1800) {
  el('notice').textContent=text
  noticeUntil=performance.now()+duration
}
function itemEvent(id,event,type,source) {
  if(driver.finished) return
  if(id) {
    if(source===0 && event==='hit') message('命中 '+race.rows[id].name,700)
    return
  }
  if(event==='swap') return sound.item('swap')
  const name=itemRules[type].name
  const words={use:name,pickup:'获得 '+name,block:'护盾挡住了'+name,hit:'受到'+name+'干扰',
    warning:'当心追踪弹！',protect:'队友开启团队护盾'}
  message(words[event],event==='warning'?1300:850)
  sound.item(event==='use'?type:event==='protect'?'team':event==='warning'?'rocket':event)
}
function suspend() {
  release()
  // A browser interruption is not a deliberate drift exit.
  state.charge=0
  state.drifting=false
  sound.pause()
  metrics.pause()
  previous=0
  accumulator=0
  dirty=true
}
function render(dt) {
  view.draw(driver,cars,seconds,dt,snap,menu,race)
  snap=false
  dirty=false
}
function clock(value) {
  const n=Math.floor(value*100)
  const pad=x=>String(x).padStart(2,'0')
  return pad(Math.floor(n/6000))+':'+pad(Math.floor(n/100)%60)+'.'+pad(n%100)
}
function start(options) {
  suspend()
  sound.unlock()
  menu=false
  config=options
  command={}
  driver.finished=false
  if(options) race=createRace(track,driver,{...options,onEvent:itemEvent})
  else {race=null;driver.reset()}
  el('menu').hidden=true
  el('hud').hidden=false
  for(const id of ['paused','setup','results']) if(el(id).open) el(id).close()
  el('raceHud').hidden=!race
  el('freeModeRow').hidden=!!race
  el('mode').textContent=race?' · 竞速':cars>1?' · '+cars+' 车':' · 单车'
  metrics.setField(race?.drivers.length || 0)
  metrics.reset()
  seconds=0
  snap=true
  message(race?'':innerHeight>innerWidth?'推荐横屏，双手更好控制':'欢乐草原 · 自由驾驶',2500)
  updateHud()
}

function updateHud() {
  itemUI(race)
  const {boost,drifting,charge}=state
  el('driftHud').hidden=!drifting && !boost
  if(drifting || boost) {
    const ready=charge>=tuning.drift.ready
    el('driftLabel').textContent=drifting ? ready?'松开小喷':'漂移蓄能' : '小喷加速'
    const ratio=drifting?charge:boost/(tuning.drift.boostMin+tuning.drift.boostExtra)
    el('driftFill').style.width=ratio*100+'%'
    el('driftFill').style.background=ready||!drifting?'#ffca34':'#61eaff'
  }
  el('countdown').hidden=!race || race.elapsed>.68
  el('reset').disabled=race?.phase==='countdown'
  if(!race) return
  el('rank').textContent=race.rank+'/'+race.rows.length
  el('lap').textContent=Math.min(laps,race.rows[0].score.completed+1)+'/'+laps
  el('clock').textContent=clock(race.rows[0].score.time??race.elapsed)
  if(!el('countdown').hidden) el('countdown').textContent=race.countdown>0?String(Math.ceil(race.countdown)):'GO!'
}

function winnerText() {
  const {winner}=race
  if(race.kind==='team') return (winner.team==='red'?'◆ 红队':'● 蓝队')+'获胜 · '+winner.name+'率先冲线'
  return winner.name+'率先冲线'
}
let nextBoard=0
function results() {
  suspend()
  el('resultTitle').textContent=race.rows.length===1?'三圈完成':'第 '+race.rank+' 名'
  el('resultTime').textContent=clock(race.rows[0].score.time)
  el('victory').textContent=race.items ? winnerText() : ''
  standings()
  el('results').showModal()
  el('results').scrollTop=0
}
function standings() {
  nextBoard=race.elapsed+.4
  el('standings').replaceChildren(...race.order.map(({name,id,score,team},i)=>{
    const item=document.createElement('li')
    if(!id) item.className='me'
    if(team) item.classList.add('team-'+team)
    const result=score.time===null ? '还差 '+Math.max(1,Math.ceil(track.length*laps-score.distance))+' m'
      : clock(score.time)
    for(const text of [i+1,name,result]) {
      const span=document.createElement('span')
      span.textContent=text
      item.append(span)
    }
    return item
  }))
}
function recover() {
  if (!active() || race?.phase==='countdown') return
  suspend()
  if(race) race.recover()
  else driver.recover()
  snap=true
  message('已安全复位')
}
function pause() {
  if (menu || el('results').open || el('preferences').open || el('performance').open) return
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
el('start').onclick=()=>start(null)
el('race').onclick=()=>el('setup').showModal()
el('cancelSetup').onclick=()=>el('setup').close()
el('go').onclick=()=>start(raceOptions())
el('restart').onclick=el('retry').onclick=()=>start(config)
el('results').oncancel=e=>e.preventDefault()
el('pause').onclick=el('resume').onclick=pause
el('reset').onclick=recover
el('home').onclick=el('resultHome').onclick=()=>{
  suspend()
  if(el('paused').open) el('paused').close()
  if(el('results').open) el('results').close()
  race=null
  el('freeModeRow').hidden=false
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
        if(race) {
          const winner=race.winner
          race.tick(input)
          if(race.items && !winner && race.winner) message(winnerText(),3000)
          command=race.rows[0].intent||{}
        } else {
          command=assisted(track,driver,input,el('freeAssist').value)
          driver.step(command)
        }
        accumulator-=tuning.dt
        seconds+=tuning.dt
        impact=Math.max(impact,state.impact)
        landing=Math.max(landing,state.landing)
        if (driver.finished) break
        if (state.rescue) {
          release()
          snap=true
          message(state.rescue+' · 已回到赛道')
          break
        }
      }
      if (document.hasFocus()) sound.update({...command,...state,impact,landing})
      render(dt)
      el('speed').textContent=Math.round(Math.abs(state.speed)*3.6)
      el('gear').textContent=state.speed<-.2?'R':''
      document.querySelector('.game .bar i').style.width=Math.min(100,Math.abs(state.speed)*100/tuning.limit)+'%'
      updateHud()
      if(now>noticeUntil) el('notice').textContent=state.grass?'草地减速':''
      if(driver.finished) results()
    } else if(race?.phase==='finishing' && el('results').open) {
      // Allow teammates to finish while viewing the results. No second frame loop.
      accumulator+=dt
      while(accumulator>=tuning.dt && race.phase==='finishing') {
        race.tick()
        accumulator-=tuning.dt
      }
      if(race.elapsed>=nextBoard || race.phase==='done') standings()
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
    ...state,...input,cars,seconds,paused:!active(),
    choice:garage.choice,
    race:race && {phase:race.phase,kind:race.kind,rank:race.rank,elapsed:race.elapsed,
      winner:race.winner?.id??null,team:race.winner?.team??null,
      inventory:race.items && race.rows.map(({slots,selected,team,shield,hit,boost})=>({slots,selected,team,shield,hit,boost})),
      boxes:race.items?.boxes.filter(b=>b.cooldown>0).length,
      rows:race.rows.map(({score,driver})=>[score.distance,score.completed,score.time,driver.state.offset])}}
})
render(0)
el('loading').hidden=true
el('start').disabled=el('race').disabled=false
requestAnimationFrame(frame)
