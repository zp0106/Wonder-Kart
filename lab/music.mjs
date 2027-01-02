import { itemIcon } from './item-ui.mjs'
// Two original instrumentals. The files include 120 ms of cyclic audio on each
// side for decoder padding. Web Audio loops the middle at exact bar boundaries.
import menu from './music/menu.mp3'
import race from './music/race.mp3'
import coast from './music/coast.mp3'
import { itemRules } from './items.mjs'
const tracks={menu:[menu,16],race:[race,21],coast:[coast,25.6]}

function soundtrack(sound) {
  let context, mode='menu', level=.3, active
  const decoded=new Map()
  function sync() {
    const ctx=sound.context()
    const name=document.hidden || !document.hasFocus() ? 'paused' : mode
    if(!ctx || ctx.state==='closed') return
    if(context!==ctx) {
      active=null
      decoded.clear()
      context=ctx
      ctx.addEventListener('statechange',sync)
    }
    const now=ctx.currentTime
    if(active && active.name!==name) {
      active.gain.setTargetAtTime(0,now,.025)
      active.source.stop(now+.14)
      active=null
    }
    if(active) {
      active.gain.setTargetAtTime(level,now,.02)
      return
    }
    if(!tracks[name] || !level || ctx.state!=='running') return
    const [data,seconds]=tracks[name]
    if(!decoded.has(name)) {
      decoded.set(name,null)
      // Fetch on first use only. The single-file export uses embedded data URLs.
      fetch(data).then(response=>{
        if(!response.ok) throw Error('music unavailable')
        return response.arrayBuffer()
      }).then(bytes=>ctx.decodeAudioData(bytes)).then(buffer=>{
        if(ctx!==context) return
        decoded.set(name,buffer)
        sync()
      }).catch(()=>{}) // Unsupported codecs must not block a game.
      return
    }
    const buffer=decoded.get(name)
    if(!buffer) return
    const volume=ctx.createGain(), source=ctx.createBufferSource()
    source.buffer=buffer
    source.loop=true
    source.loopStart=.12
    source.loopEnd=.12+seconds
    volume.gain.value=0
    volume.gain.setTargetAtTime(level,now,.04)
    source.connect(volume)
    volume.connect(ctx.destination)
    source.onended=()=>{source.disconnect();volume.disconnect()}
    source.start(now,source.loopStart)
    active={name,source,gain:volume.gain}
  }
  function activate() {
    if(sound.context()?.state==='running' && context===sound.context()) return
    sound.unlock()
    sync()
  }
  for(const type of ['pointerdown','pointerup','keydown']) window.addEventListener(type,activate,true)
  for(const type of ['focus','blur','pageshow']) window.addEventListener(type,sync)
  document.addEventListener('visibilitychange',sync)
  return {
    volume(v){level=v;sync()},
    scene(v){if(v!==mode){mode=v;sync()}}
  }
}

const alerts={
  warning:['⚠ 追踪弹来袭','#ef371e'],
  landed:['✦ 命中对手','#ffb722'],
  hit:['✹ 受到攻击','#ed493e'],
  slip:['〰 小心打滑','#ffd64a'],
  block:['✓ 成功抵挡','#53e6ef']
}
export function createAudioUI(sound) {
  const music=soundtrack(sound)
  const get=id=>document.getElementById(id)
  get('volume').insertAdjacentHTML('afterend',
    '<label for="musicVolume">音乐音量 <output id="musicLevel">30%</output></label>'+
    '<input type="range" min="0" max="100" id="musicVolume" value="30">')
  const slider=get('musicVolume'),mute=get('mute')
  function volume(){
    get('musicLevel').textContent=slider.value+'%'
    music.volume(mute.checked?0:Number(slider.value)/100)
  }
  slider.addEventListener('input',volume)
  mute.addEventListener('change',volume)
  volume()
  const style=document.createElement('style')
  style.textContent=`
    .game #musicVolume{padding:0;margin:8px 0;height:30px;accent-color:#1376ce;touch-action:pan-y}
    #wkFeedback{position:absolute;inset:0;pointer-events:none;z-index:1;box-shadow:inset 0 0 25px -4px var(--accent)}
    #wkFeedback b{position:absolute;top:calc(var(--top) + 60px);left:50%;transform:translateX(-50%);white-space:nowrap;background:#102951f7;border:2px solid var(--accent);color:var(--accent);padding:5px 13px;border-radius:17px;font-size:clamp(13px,2vh,18px)}
    #wkFeedback[data-type=warning] b{background:#b42718;color:#fff;border-color:#ffeb62}
    #wkFeedback[data-type=hit] b{color:white}
    #wkFeedback:not([hidden]) ~ #notice{display:none}
    @media(max-width:540px),(max-aspect-ratio:93/100) and (max-width:600px){
      #wkFeedback b{top:calc(var(--top) + 105px)}
    }
    @media(prefers-reduced-motion:no-preference) {
      #wkFeedback[data-type=warning] b{animation:wkAlarm .45s ease-in-out infinite alternate}
      @keyframes wkAlarm{to{transform:translateX(-50%) scale(1.07)}}
    }`
  document.head.append(style)
  const overlay=document.createElement('div')
  overlay.id='wkFeedback'
  overlay.hidden=true
  overlay.setAttribute('role','status')
  const text=document.createElement('b')
  overlay.append(text)
  get('notice').before(overlay)
  let timeout
  function clear(){clearTimeout(timeout);overlay.hidden=true}
  function event(type,item){
    if(!alerts[type]) return
    const effect={ice:'freeze',water:'splash',cloud:'storm',tornado:'tornado'}
    sound.item(type==='block'?'shatter':type==='hit' && effect[item]?effect[item]:type)
    if(type==='landed' && !overlay.hidden && overlay.dataset.type==='warning') return
    clear()
    const [label,color]=alerts[type]
    const name=itemRules[item]?.name
    text.textContent=type==='warning' && name ? '⚠ '+name+'来袭' :
      type==='hit' && name ? '✹ '+name+'命中' : type==='block' ? '✦ 护盾破裂 · 已挡住' : label
    if(item) text.insertAdjacentHTML('afterbegin',itemIcon(item))
    overlay.style.setProperty('--accent',color)
    overlay.dataset.type=type
    overlay.hidden=false
    const windowMs=itemRules[item]?.flight*1000 || (item==='banana'?850:1750)
    timeout=setTimeout(clear,type==='warning'?windowMs:720)
  }
  return {scene(name){if(!tracks[name] || name==='menu') clear();music.scene(name)},event}
}
