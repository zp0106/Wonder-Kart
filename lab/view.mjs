import {viewportSize} from './fullscreen.mjs'
import {deviceView} from './device-view.mjs'
import { Group, Scene, Fog, WebGLRenderer, PerspectiveCamera, HemisphereLight, DirectionalLight, CanvasTexture, SRGBColorSpace } from 'three'
import { meadow } from './meadow.mjs'
import { createKarts } from './kart-view.mjs'
import { previews } from './models.mjs'
import { createItemView } from './item-view.mjs'
import { chase } from './chase.mjs'

export function createView(canvas,track,limit) {
  const boot=window.wkBoot
  boot.phase='上下文创建'
  let gl
  for(const antialias of boot.low?[false]:[true,false]){
    try{gl=canvas.getContext('webgl2',{antialias,alpha:false,powerPreference:'low-power'})}catch{}
    if(gl)break
    boot.low=true
  }
  if(!gl){
    boot.gl='null'
    if(!window.WebGL2RenderingContext)boot.phase='缺少 WebGL 2'
    throw Error()
  }
  boot.gl='created'
  boot.low ||= gl.getParameter(gl.MAX_TEXTURE_SIZE)<4096
  boot.phase='渲染器初始化'
  const renderer=new WebGLRenderer({canvas,context:gl,antialias:!boot.low,alpha:false})
  renderer.debug.onShaderError=()=>{boot.phase='着色器编译';throw Error()}
  boot.phase='场景资源'
  const storm=document.createElement('div')
  storm.id='wkStorm'
  storm.hidden=true
  canvas.after(storm)
  const scene=new Scene(), camera=new PerspectiveCamera(51,1,.12,300)
  const sky=document.createElement('canvas')
  sky.width=2;sky.height=256
  const ctx=sky.getContext('2d')
  const g=ctx.createLinearGradient(0,0,0,140)
  g.addColorStop(0,'#229ef5');g.addColorStop(.63,'#82daff');g.addColorStop(1,'#e8fcff')
  ctx.fillStyle=g;ctx.fillRect(0,0,2,256)
  scene.background=new CanvasTexture(sky)
  scene.background.colorSpace=SRGBColorSpace
  scene.fog=new Fog(0xc4eff9,38,181)
  scene.add(new HemisphereLight(0xfffaff,0xb9cbea,2.05))
  const sun=new DirectionalLight(0xfff5d2,2.02)
  sun.position.set(-10,17,8)
  scene.add(sun)
  const worlds=new Map()
  const pose=createKarts(scene)
  let animate,items,follow
  function select(route) {
    track=route
    const sunset=track.series==='desert'
    if(track.series==='polar'){
      const night=ctx.createLinearGradient(0,0,0,160)
      for(const [u,c] of [[0,'#121542'],[.48,'#513ca0'],[.64,'#18d8ba'],[.76,'#2877a5'],[1,'#bceeff']])night.addColorStop(u,c)
      ctx.fillStyle=night
    }else if(sunset){
      const dusk=ctx.createLinearGradient(0,0,0,150)
      dusk.addColorStop(0,'#7044a5')
      dusk.addColorStop(.55,'#ff8861')
      dusk.addColorStop(1,'#ffe49a')
      ctx.fillStyle=dusk
    }else ctx.fillStyle=g
    ctx.fillRect(0,0,2,256)
    scene.background.needsUpdate=true
    scene.fog.color.set(sunset?0xffc786:0xc4eff9)
    let world=worlds.get(track)
    if(!world) {
      if(boot.low)for(const [key,old] of worlds){
        scene.remove(old.group)
        old.group.traverse(m=>{
          m.geometry?.dispose()
          if(m.material&&!Array.isArray(m.material)){m.material.map?.dispose();m.material.dispose()}
          if(m.isInstancedMesh)m.dispose()
        })
        worlds.delete(key)
      }
      const group=new Group()
      scene.add(group)
      world={group,devices:deviceView(group,track),animate:meadow(group,track),items:createItemView(group,track)}
      worlds.set(track,world)
    }
    for(const w of worlds.values()) w.group.visible=w===world
    animate=world.animate
    items=world.items
    follow=chase(camera,track,limit)
  }
  select(track)
  function resize() {
    const {width,height}=viewportSize()
    camera.aspect=width/height
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio,boot.low?1:1.5,(boot.low?900:1500)/Math.max(width,height)))
    renderer.setSize(width,height,false)
  }
  resize()
  function draw(driver,cars,seconds,dt,snap,menu,race=null) {
    const portrait=camera.aspect<.93
    if(menu) {
      camera.near=.12
      camera.fov=portrait?57:42
      camera.updateProjectionMatrix()
      // The ground height changes with the selected course. Keep the menu
      // camera and look target aligned with the road-relative kart preview.
      const p=track.at(32)
      const gap=portrait?Math.max(6.65,3.56/camera.aspect):Math.max(5.35,9/camera.aspect)
      camera.position.set(p.x+Math.sin(p.yaw)*gap,p.y+(portrait?2.29:2.19),p.z+Math.cos(p.yaw)*gap)
      camera.lookAt(p.x,p.y+(portrait?.87:.97),p.z)
    } else follow(driver,dt,snap)
    const cloudy=!menu && race?.me.hit>0 && race.me.hitType==='cloud'
    if(storm.hidden===cloudy) storm.hidden=!cloudy
    pose(driver,track,cars,seconds,menu,portrait,race?.opponents,camera,race?.rows)
    worlds.get(track).devices?.(driver.field)
    items(race,seconds,camera)
    if(typeof animate==='function') animate(seconds)
    renderer.render(scene,camera)
    if(!boot.ready && (gl.isContextLost()||gl.getError()===gl.OUT_OF_MEMORY)){
      boot.gl=gl.isContextLost()?'lost':'oom'
      boot.phase='首帧资源'
      throw Error()
    }
  }
  return {draw,resize,select,customize:pose.customize,previews:()=>previews(renderer)}
}
