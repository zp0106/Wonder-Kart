// The visible Safari viewport may be shorter than the layout viewport.
// Never try to conceal browser-owned chrome by scrolling, zooming or locking orientation.
export function viewportSize(win=window){
  const v=win.visualViewport
  if(v && Math.abs(v.scale-1)<.01 && v.width>0 && v.height>0)
    return {width:Math.max(1,Math.floor(v.width)),height:Math.max(1,Math.floor(v.height)),x:Math.max(0,v.offsetLeft||0),y:Math.max(0,v.offsetTop||0)}
  return {width:Math.max(1,Math.floor(win.innerWidth)),height:Math.max(1,Math.floor(win.innerHeight)),x:0,y:0}
}
export function displayMode({standalone,canFullscreen}){
  return standalone?'standalone':canFullscreen?'native':'install'
}
export function fitViewport(onResize){
  const style=document.documentElement.style
  let previous
  function update(){
    const size=viewportSize()
    if(previous && Object.keys(size).every(k=>size[k]===previous[k]))return
    const rotated=previous && (previous.width>previous.height)!==(size.width>size.height)
    for(const [key,value] of Object.entries(size))style.setProperty('--wk-'+key,value+'px')
    style.setProperty('--wk-vh',size.height/100+'px')
    style.setProperty('--wk-bottom',Math.max(0,window.innerHeight-size.height-size.y)+'px')
    previous=size
    onResize?.(Boolean(rotated))
  }
  let pending=0
  const schedule=()=>{
    if(pending)return
    pending=requestAnimationFrame(()=>{pending=0;update()})
  }
  window.addEventListener('resize',schedule)
  window.addEventListener('pageshow',schedule)
  window.visualViewport?.addEventListener('resize',schedule)
  window.visualViewport?.addEventListener('scroll',schedule)
  update()
  return {update}
}
export function fullscreenControls(suspend){
  const root=document.documentElement
  const race=document.getElementById('fullscreen')
  const menu=document.getElementById('menuFull')
  const help=document.getElementById('fullHelp')
  const mq=matchMedia('(display-mode: standalone)')
  const request=root.requestFullscreen||root.webkitRequestFullscreen
  const exit=document.exitFullscreen||document.webkitExitFullscreen
  const isFull=()=>Boolean(document.fullscreenElement||document.webkitFullscreenElement)
  const mode=()=>displayMode({
    standalone:mq.matches||navigator.standalone===true,
    canFullscreen:Boolean(request&&exit&&(document.fullscreenEnabled!==false||document.webkitFullscreenEnabled))
  })
  function refresh(){
    const m=mode()
    race.hidden=m!=='native'
    menu.hidden=m==='standalone'
    const label=isFull()?'退出全屏':'全屏'
    race.setAttribute('aria-label',label)
    race.title=label
    menu.querySelector('span').textContent=label
  }
  const showHelp=()=>{if(!help.open){suspend?.();help.showModal()}}
  async function toggle(){
    if(mode()==='install')return showHelp()
    try{
      if(isFull())await exit.call(document)
      else await request.call(root)
    }catch{showHelp()}
    refresh()
  }
  menu.onclick=toggle
  race.onclick=toggle
  document.getElementById('fullHelpClose').onclick=()=>help.close()
  document.getElementById('fullHelpExport').onclick=()=>document.getElementById('exportSave').click()
  document.addEventListener('fullscreenchange',refresh)
  document.addEventListener('webkitfullscreenchange',refresh)
  mq.addEventListener?.('change',refresh)
  window.addEventListener('pageshow',refresh)
  refresh()
}
