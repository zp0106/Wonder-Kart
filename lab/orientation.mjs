import {viewportSize} from './fullscreen.mjs'
// Keep the actual viewport usable when WebKit declines orientation locking.
export function orientation(release){
  const mode=document.querySelector('#orientation'),hint=document.querySelector('#rotateHint')
  const key='wonder-kart.orientation'
  try {mode.value=localStorage.getItem(key)||'auto'}catch{}
  if(!mode.value)mode.value='auto'
  function refresh(){
    const {width,height}=viewportSize()
    const wide=width>height
    hint.hidden=mode.value==='auto'||(mode.value==='landscape')===wide
    hint.textContent=wide?'请将设备竖过来，比赛会继续':'请将设备横过来，比赛会继续'
  }
  async function apply(){
    release()
    try{
      if(mode.value==='auto') screen.orientation?.unlock?.()
      else await screen.orientation?.lock?.(mode.value)
    }catch{}
    refresh()
  }
  mode.onchange=()=>{
    try{localStorage.setItem(key,mode.value)}catch{}
    apply()
  }
  window.addEventListener('resize',refresh)
  window.visualViewport?.addEventListener('resize',refresh)
  document.addEventListener('fullscreenchange',apply)
  if(mode.value==='auto')refresh()
  else apply()
}
