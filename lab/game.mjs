import {fitViewport,fullscreenControls,viewportSize} from './fullscreen.mjs'
import {backups} from "./backup.mjs"
import {orientation} from './orientation.mjs'
import {devices} from './devices.mjs'
import { courses, series } from './courses.mjs'
import { setupCourses } from './course-ui.mjs'
import { raceDisplay } from './festival.mjs'
import { createFamily } from './family.mjs'
import { createAudioUI } from './music.mjs'
let track=courses.grass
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
window.wkBoot.phase="界面初始化"
const garage = createGarage(view)
let driver = createDriver(track)
const sound = createSound()
const display=raceDisplay(sound)
const audioUI=createAudioUI(sound)
let { state } = driver
let race=null, config=null, command={}, receipt=null
let menu=true, lost=false, cars=1, snap=true, dirty=true
let seconds=0, previous=0, accumulator=0, noticeUntil=0
const active = () => !menu && !lost && !document.hidden &&
  !el('fullHelp').open && !el('results').open && !el('paused').open && !el('preferences').open && !el('performance').open
function itemAction(name) {
  if(!active() || race?.phase!=='racing' || driver.finished) return
  if(name==='nitro' ? race.kind!=='pure' : !race.items) return
  sound.unlock()
  if(family.action(name)) return
  if(name==='nitro') {
    if(race.nitro()) sound.item('boost')
  } else race.items[name]()
  itemUI(race)
}
const actions={use:(key='use')=>itemAction(key),swap:()=>itemAction('swap')}
const itemUI=createItemUI(actions)
el('nitro').onpointerdown=e=>{e.preventDefault();itemAction('nitro')}
el('nitro').onclick=e=>{if(!e.detail) itemAction('nitro')}
const { input, release } = controls({active,unlock:sound.unlock,reset:recover,toggle:pause,...actions})
orientation(release)
const family=createFamily({start,home,getRace:()=>race,input,garage,feedback:itemEvent,notify:message})
const metrics = createMetrics(canvas, n=>{
  cars=n
  el('mode').textContent=n>1?' · '+n+' 车':' · 单车'
  suspend()
},'V1.2')

function message(text,duration=1800) {
  el('notice').textContent=text
  noticeUntil=performance.now()+duration
}
function itemEvent(id,event,type,source) {
  if(driver.finished || !race) return
  if(id!==race.self) {
    if(source===race.self && (event==='hit' || event==='block'))
      audioUI.event(event==='hit'?'landed':'deflected',type,race.rows[id]?.name)
    return
  }
  if(event==='hit' || event==='block' || event==='warning') {
    audioUI.event(event==='hit' && type==='banana' ? 'slip':event,type)
    return
  }
  if(event==='swap') return sound.item('swap')
  const name=itemRules[type]?.name
  if(!name) return
  message(event==='pickup'?'获得 '+name:event==='protect'?'队友开启团队护盾':name,850)
  sound.item(event==='use'?type:event==='protect'?'team':event)
}
function selectRoute(id) {
  const next=courses[id] || courses.grass
  markRoute(next.id)
  if(next===track) return
  track=next
  view.select(track)
  driver=createDriver(track)
  state=driver.state
  dirty=snap=true
}
const markRoute=setupCourses(selectRoute)
function suspend() {
  release()
  // A browser interruption is not a deliberate drift exit.
  if(!family.playing) {state.charge=0; state.drifting=false; state.jetWindow=state.turnSign=0}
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
  display.reset()
  suspend()
  sound.unlock()
  menu=false
  if(options?.track) selectRoute(options.track)
  garage.closeStore()
  config=options
  // Local restarts are new contests. Network reconnects reuse the authority's round.
  receipt=options && (options.humans ? options.round :
    (globalThis.crypto?.randomUUID?.() || Date.now()+'-'+Math.random()))
  el('goalProgress').hidden=true
  el('reward').textContent=''
  command={}
  driver.finished=false
  const look=options?.humans?.[options.self]?.look ?? garage.choice
  view.customize(look)
  if(options) race=createRace(track,driver,{aiSeed:Math.random()*4294967296,...options,look,onEvent:(...args)=>{
    family.event(...args)
    itemEvent(...args)
  }})
  else {race=null;driver.look=look;driver.setBody(look.body);driver.reset();if(driver.field) Object.assign(driver.field,devices(track))}
  const net=!!options?.humans
  el('restart').hidden=net && options.self!==0
  el('restart').textContent=net?'结束比赛并返回房间':'重新开始'
  el('retry').hidden=net && options.self!==0
  el('retry').textContent=net?'↻ 返回房间再赛':'↻ 再赛一场'
  el('home').textContent=net?'退出房间':'返回主菜单'
  el('resultHome').textContent=net?'退出房间':'主菜单'
  el('paused').querySelector('h2').textContent=net?'联机比赛仍在进行':'已暂停'
  el('menu').hidden=true
  el('hud').hidden=false
  for(const id of ['paused','setup','results']) if(el(id).open) el(id).close()
  el('raceHud').hidden=!race
  el('freeModeRow').hidden=!!race
  el('mode').textContent=net?' · 联机':race?' · 竞速':cars>1?' · '+cars+' 车':' · 单车'
  metrics.setField(race?.drivers.length || 0)
  metrics.reset()
  lastCue=state.serial
  seconds=0
  snap=true
  message(race?'':viewportSize().height>viewportSize().width?'推荐横屏，双手更好控制':track.name+' · 自由驾驶',2500)
  updateHud()
}

function updateHud() {
  itemUI(race)
  const {boost,drifting,charge,burn}=state
  el('nitro').hidden=race?.kind!=='pure'
  if(!el('nitro').hidden) {
    const n=race.me.nitro, btn=el('nitro')
    btn.classList.toggle('ready',n>=1)
    btn.classList.toggle('firing',burn>0)
    btn.style.setProperty('--fill',Math.min(100,n*100)+'%')
    btn.querySelector('span').textContent=n>=1?'×'+Math.floor(n):burn>0?'喷射':'氮气'
  }
  const tip=state.jetWindow>0?'🔥 点油门小喷':state.kick>0?'🚦 起步喷射':state.tow>0?'💨 尾流冲刺':race?.elapsed<1.15?({early:'起步太早',late:'起步稍晚'})[state.grade]:null
  el('driftHud').hidden=!drifting && !boost && !tip
  if(drifting || boost || tip) {
    const ready=charge>=tuning.drift.ready
    el('driftLabel').textContent=tip || (drifting ? ready?'松漂移':'漂移蓄能' : '小喷加速')
    const ratio=tip?1:drifting?charge:boost/(tuning.drift.boostMin+tuning.drift.boostExtra)
    el('driftFill').style.width=ratio*100+'%'
    el('driftFill').style.background=ready||!drifting?'#ffca34':'#61eaff'
  }
  display.update(track,driver,race)
  el('reset').disabled=race?.phase==='countdown'
  if(!race) return
  el('rank').textContent=race.rank+'/'+race.rows.length
  el('clock').textContent=clock(race.me.score.time??race.elapsed)
}

function winnerText() {
  const {winner}=race
  if(race.kind==='team') return (winner.team==='red'?'◆ 红队':'● 蓝队')+'获胜 · '+winner.name+'率先冲线'
  return winner.name+'率先冲线'
}
let nextBoard=0
function results() {
  display.finish(race)
  const ticket=receipt
  garage.settle(ticket,race,config).then(text=>{
    if(ticket===receipt){
      el('reward').textContent=text
      const goal=garage.progress()
      el('goalProgress').hidden=!goal
      el('goalProgress').textContent=goal
    }
  })
  suspend()
  el('resultTime').textContent=clock(race.me.score.time)
  el('victory').textContent=(race.items || family.playing) && race.winner ? winnerText() : ''
  standings()
  el('results').showModal()
  el('results').scrollTop=0
}
function standings() {
  display.standings(race)
  nextBoard=race.phase==='done'?Infinity:race.elapsed+.4
  el('standings').replaceChildren(...race.order.map(({name,id,score,team,retired,absent},i)=>{
    const item=document.createElement('li')
    if(id===race.self) item.className='me'
    if(team) item.classList.add('team-'+team)
    const result=score.time===null && (retired || absent) ? (retired?'已退出':'重连中') : score.time===null ? '还差 '+Math.max(1,Math.ceil(track.length*laps-score.distance))+' m'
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
  if(family.action('recover')) return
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
  el("saves").hidden=!menu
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
el('restart').onclick=el('retry').onclick=()=>family.playing?family.again():start(config)
el('results').oncancel=e=>e.preventDefault()
el('pause').onclick=el('resume').onclick=pause
el('reset').onclick=recover
el('home').onclick=el('resultHome').onclick=()=>{family.leave();home()}
// Handle taps even when iOS suppresses the synthetic click after a gesture.
for(const id of ['retry','resultHome','pause','resume','home','reset','restart','go']){
  const button=el(id)
  let touch
  button.addEventListener('touchstart',e=>{touch=e.changedTouches[0].identifier},{passive:true})
  button.addEventListener('touchcancel',()=>{touch=null})
  button.addEventListener('touchend',e=>{
    const t=[...e.changedTouches].find(t=>t.identifier===touch)
    if(!t || !e.cancelable)return
    touch=null
    e.preventDefault()
    if(button.contains(document.elementFromPoint(t.clientX,t.clientY))) button.click()
  },{passive:false})
}
function home() {
  for(const id of ['preferences','performance','fullHelp']) if(el(id).open) el(id).close()
  suspend()
  if(el('paused').open) el('paused').close()
  if(el('results').open) el('results').close()
  if(el('atlas').open) el('atlas').close()
  view.customize(garage.choice)
  receipt=race=config=null
  driver.finished=false
  el('freeModeRow').hidden=false
  menu=true
  el('hud').hidden=true
  el('menu').hidden=false
}
el('meter').addEventListener('click', suspend)
// The close event is queued. Input is already released on open, so don't
// discard new keys pressed between dismissal and the next frame.
for(const id of ['paused','performance','preferences']) el(id).addEventListener('close',()=>{previous=0})

fullscreenControls(suspend)
function resize(rotated=true) {
  if(rotated)suspend()
  view.resize()
  dirty=true
}
fitViewport(resize)
for (const type of ['orientationchange','pageshow','pagehide','blur']) window.addEventListener(type,suspend)
document.addEventListener('visibilitychange',suspend)
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault()
  lost=true
  suspend()
  window.wkBoot.gl='lost'
  message('图形中断，等待恢复',Infinity)
  setTimeout(()=>{if(lost){window.wkBoot.phase='上下文丢失';window.wkBoot.fail()}},8000)
})
canvas.addEventListener('webglcontextrestored',()=>{
  lost=false
  window.wkBoot.gl='restored'
  resize()
  snap=true
  message('已恢复')
})

let lastCue=0
let lastMenuFrame=-Infinity
function frame(now){
  try{advance(now)}catch(error){
    release()
    window.wkBoot.phase='比赛运行'
    for(const d of document.querySelectorAll('dialog[open]'))d.close()
    window.wkBoot.fail(error)
  }
}
function advance(now) {
  const dt=previous?Math.min(.15,Math.max(0,(now-previous)/1000)):0
  previous=now
  const playing=active()
  audioUI.scene(menu?'menu':playing?series[track.series].music:'paused')
  if(!lost && !document.hidden) {
    const network=family.playing
    if(network) family.update(dt)
    if(playing || network || (race?.phase==='finishing' && el('results').open)) {
      if(playing) metrics.frame(now)
      let impact=0, landing=0
      const winner=race?.winner
      if(!family.guest && (!network || family.connected)) {
        accumulator+=dt
        while(accumulator>=tuning.dt) {
          if(race) {
            race.tick(input)
            command=race.me.intent||{}
          } else {
            command=assisted(track,driver,input,el('freeAssist').value)
            if(driver.field) driver.field.time=seconds
            driver.step(command)
          }
          accumulator-=tuning.dt
          seconds+=tuning.dt
          impact=Math.max(impact,state.impact)
          landing=Math.max(landing,state.landing)
          if(race?.phase==='done' || (driver.finished && playing)) break
          if(state.rescue && !driver.finished) {
            release()
            snap=true
            message(state.rescue+' · 已回到赛道')
            break
          }
        }
      } else if(family.guest) {
        seconds=race.elapsed
        command=input
      }
      if(playing) {
        if(!winner && race?.winner && (race.items || network)) message(winnerText(),2700)
        if(document.hasFocus()) sound.update({...command,...state,impact,landing})
        if(state.serial!==lastCue){
          lastCue=state.serial
          sound.item(["spring","cliff"].includes(state.cue)?"pad":state.cue,Number(el('deviceVolume').value)/100)
          message(({spring:'⇈ 树冠弹射',cliff:'↗ 飞越峡谷',trick:'🎯 精准落地！加速',pad:'⚡ 加速！',crate:'木箱破碎',gate:'小心移动路障',rock:'避开石墩'})[state.cue],650)
        }
        render(dt)
        el('speed').textContent=Math.round(Math.abs(state.speed)*3.6)
        el('gear').textContent=state.speed<-.2?'R':''
        document.querySelector('.game .bar i').style.width=Math.min(100,Math.abs(state.speed)*100/driver.limit)+'%'
        if(family.guest && family.delay!==null) el('mode').textContent=' · '+family.delay+'ms'
        updateHud()
        if(now>noticeUntil) el('notice').textContent=state.grass?(track.series==='desert'?'沙丘减速':track.series==='polar'?'积雪减速':'草地减速'):state.surface==='ice'?'❄ 冰面 · 提前刹车':state.surface==='quicksand'?'⌛ 流沙减速':state.surface==='sand'?'浮沙减速':''
      }
      if(driver.finished && !el('results').open) {
        for(const id of ['paused','preferences','performance']) if(el(id).open) el(id).close()
        results()
      } else if(el('results').open && (race.elapsed>=nextBoard || (race.phase==='done' && Number.isFinite(nextBoard)))) standings()
      if(race?.phase==='done') accumulator=0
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
    choice:garage.choice,track:track.id,connected:family.connected,delay:family.delay,
    race:race && {self:race.self,nitro:race.me.nitro,looks:race.drivers.map(d=>d.look),phase:race.phase,kind:race.kind,rank:race.rank,elapsed:race.elapsed,
      winner:race.winner?.id??null,team:race.winner?.team??null,
      inventory:race.items && race.rows.map(({slots,selected,team,shield,hit,hitType,boost})=>({slots,selected,team,shield,hit,hitType,boost})),
      boxes:race.items?.boxes.filter(b=>b.cooldown>0).length,
      rows:race.rows.map(({score,driver})=>[score.distance,score.completed,score.time,driver.state.offset])}}
})
window.wkBoot.phase="首帧"
render(0)
el('loading').hidden=true
el('family').disabled=el('start').disabled=el('race').disabled=false
backups()
requestAnimationFrame(frame)
