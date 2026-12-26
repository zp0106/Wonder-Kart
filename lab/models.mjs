// Visual choices never touch the driver's rigid body, tire positions or tune.
import {
  Group, Mesh, TorusGeometry, MeshLambertMaterial, CylinderGeometry, SphereGeometry,
  Color, BoxGeometry, Float32BufferAttribute, HemisphereLight, DirectionalLight,
  Scene, OrthographicCamera, WebGLRenderTarget, SRGBColorSpace
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { kart } from './scene.mjs'

export const characters=['桃桃兔','橘子虎','豆苗龙','团子熊']
export const bodies=['闪电','泡泡','飞翼']
export const colors=['#ff381b','#ffab05','#11bf76','#00a3f3','#8c44eb','#ff4199']

// Keep the dimensions and silhouette, reducing subdivisions for the field.
function compact(geo) {
  const {width,height,depth,radius}=geo.parameters
  switch(geo.type) {
    case 'RoundedBoxGeometry': return radius>.1
      ? new RoundedBoxGeometry(width,height,depth,1,radius)
      : new BoxGeometry(width,height,depth)
    case 'SphereGeometry': return new SphereGeometry(radius,10,7)
    case 'CylinderGeometry': return new CylinderGeometry(1,1,height,12)
    default: return geo
  }
}

export function batch(group, layer, low = !!layer) {
  const parts = []
  for (const part of group.children) {
    const color = part.material.color
    const tinted = [paint,0xff2611,0xffb400].includes(color.getHex())
    if (layer && (layer==='paint')!==tinted) continue
    part.updateMatrix()
    const source = low ? compact(part.geometry) : part.geometry
    const geo = source.index ? source.toNonIndexed() : source.clone()
    geo.applyMatrix4(part.matrix)
    const c = layer==='paint' ? new Color(0xffffff) : color
    const n = geo.attributes.position.count
    const array = new Float32Array(n*3)
    for (let i=0;i<n;i++) c.toArray(array,i*3)
    geo.setAttribute('color',new Float32BufferAttribute(array,3))
    geo.deleteAttribute('uv')
    parts.push(geo)
  }
  return new Mesh(mergeGeometries(parts), new MeshLambertMaterial({vertexColors:true}))
}

const ink=0x102343, cream=0xfff8df, white=0xffffff, paint=0xff391a, lemon=0xffc71c
const ball=new SphereGeometry(1,16,10)
const bead=new SphereGeometry(1,10,7)
const ring=new TorusGeometry(.042,.012,6,12,Math.PI)
const head=new SphereGeometry(1,26,16)
const tube=new CylinderGeometry(1,1,1,16)
const cone=new CylinderGeometry(.04,1,1,10)
const paintPots=new Map()
function tools(group) {
  function put(geo,c,x,y,z,w=1,h=1,d=1) {
    if(!paintPots.has(c)) paintPots.set(c,new MeshLambertMaterial({color:c}))
    const mesh=new Mesh(geo,paintPots.get(c))
    mesh.position.set(x,y,z)
    mesh.scale.set(w,h,d)
    group.add(mesh)
    return mesh
  }
  const box=(c,x,y,z,w,h,d,r=.04)=>put(new RoundedBoxGeometry(w,h,d,1,r),c,x,y,z)
  const orb=(c,x,y,z,w,h=w,d=w)=>put(Math.max(w,h,d)<.105?bead:ball,c,x,y,z,w,h,d)
  return {put,box,orb}
}

const pink=0xff93b6, coral=0xfb3968, orange=0xff8c11, mint=0x26d49d
const fur=[pink,orange,mint,cream]
function makeHead(id) {
  const group=new Group(), {put,orb}=tools(group)
  put(head,fur[id],0,1.095,0,.58,.495,.526)
  const rabbit=id===0, tiger=id===1, dragon=id===2, panda=id===3
  for(const s of [-1,1]) {
    if(rabbit) {
      const angle=s===1?-.52:.23
      const y=s===1?1.684:1.721
      orb(pink,.296*s,y,.014,.155,.363,.141).rotation.z=angle
      orb(coral,.296*s,y,-.062,.106,.271,.086).rotation.z=angle
    }
    if(tiger || panda) {
      orb(panda?ink:orange,.418*s,1.446,.028,.196,.207,.167)
      orb(panda?0x385380:0x7b3212,.427*s,1.455,-.051,.129,.136,.112)
      if(tiger) {
        for(const y of [1.035,1.202]) {
          orb(0x723016,.527*s,y,-.002,.064,.044,.239).rotation.z=-.25*s
        }
      } else orb(ink,.235*s,1.107,-.464,.15,.181,.075).rotation.z=.45*s
    }
    if(dragon) {
      orb(0x078873,.495*s,1.311,.01,.12,.22,.095).rotation.z=-s*.78
      for(const y of [1.05,1.18]) orb(0x069d89,s*.549,y,.117,.036,.047,.057)
    }
    if(!dragon) {
      const cheek=tiger?.137:.105
      orb(cream,s*.085,.976,-.461,cheek,.11,.103)
    }
    const z=panda?-.526:-.484
    orb(ink,.232*s,1.13,z,.071,.109,.053)
    orb(white,.232*s-.018,1.175,z-.041,.029)
    orb(0xff8182,.354*s,1.014,-.418,.084,.047,.028).rotation.y=-.66*s
    if(!dragon) put(ring,ink,s*.042,.98,-.56).rotation.z=Math.PI
  }
  if(rabbit) {
    for(const s of [-1,1]) {
      orb(0x06cbb6,-.419,1.47+s*.064,-.28,.13,.086,.081).rotation.z=-.82*s
      orb(0x06cbb6,s*.114,1.257,.481,.135,.091,.072).rotation.z=.29*s
    }
    orb(lemon,-.424,1.464,-.33,.067)
    orb(lemon,0,1.257,.534,.073)
  }
  if(tiger) {
    for(const s of [-1,0,1]) {
      orb(0x713328,s*.128,1.451,-.279,.044,.075,.169).rotation.x=-.624
      orb(0x713328,s*.151,1.413,.324,.049,.184,.086).rotation.x=-.71
    }
  }
  if(dragon) {
    for(const [y,z,angle] of [[1.57,-.10,-.26],[1.55,.168,.44],[1.422,.366,.85],[1.231,.492,1.28],[1.016,.514,1.72]]){
      put(cone,lemon,0,y,z,.129,.342,.146).rotation.x=angle
    }
    orb(0xbdff9a,0,.964,-.468,.298,.176,.194)
    for(const s of [-1,1]) orb(0x075c57,s*.098,1.018,-.646,.022,.031,.014)
    put(ring,ink,0,.952,-.66,1.3,1,1).rotation.z=Math.PI
  } else orb(tiger || panda?ink:coral,0,1.012,-.569,.053,.038,.031)
  if(panda) {
    orb(mint,0,1.568,.01,.051,.128,.05)
    for(const s of [-1,1]) orb(s>0?0x87db29:0x1db06d,s*.116,1.701,.021,.169,.072,.11).rotation.z=s*.49
  }
  return batch(group)
}

// Preserve the original frame, bucket seat, side pods, exhausts and road clearance.
// Only the original sports kart keeps its spoiler and squared hood.
function decorate(shell,id) {
  const {put,box,orb}=tools(shell)
  if(id!==0) for(const m of [...shell.children]) {
    const {y,z}=m.position
    const rearWing=y>.25 && z>1
    const hood=y>0 && z<-.5
    if(rearWing || hood) shell.remove(m)
  }
  put(new TorusGeometry(.273,.044,7,18),ink,0,.461,-.68).rotation.x=.35
  box(ink,0,.396,-.68,.55,.048,.06)
  box(ink,0,.393,-.287,.65,.493,.567,.17)
  for(const s of [-1,1]) {
    orb(paint,.36*s,.396,-.404,.145,.146,.33).rotation.x=.22
    orb(cream,.316*s,.493,-.63,.125,.125,.132)
    box(ink,s*.531,-.044,1.46,.45,.154,.035)
    box(0xff3720,s*.531,-.03,1.492,.37,.091,.023)
    put(tube,lemon,s*.851,-.206,.47,.105,.17,.105)
  }
  if(id===0) {
    box(ink,0,-.137,-1.385,1.91,.24,.31,.105)
    box(paint,0,-.014,-1.4,1.83,.17,.27,.075)
    box(cream,0,.344,-.91,.29,.021,.74,.01)
    box(cream,0,.118,-1.361,.27,.265,.04)
    box(cream,0,.022,-1.545,.29,.080,.018)
    for(const s of [-1,1]) {
      box(ink,s*.485,.151,-1.336,.275,.156,.064)
      box(0xffeda5,s*.485,.164,-1.38,.218,.091,.034)
      box(cream,s*.745,-.026,-1.54,.237,.044,.024)
      box(cream,s*.42,.616,1.409,.27,.061,.014)
      for(const z of [-.175,.035,.245]) box(cream,s*1.097,-.015,z,.014,.25,.07).rotation.x=-.4
    }
  } else if(id===1) {
    // A rounded roadster with huge circular lamps, wraparound trim and tail pods.
    orb(paint,0,.126,-.93,.836,.311,.587)
    box(cream,0,-.1,-1.355,1.96,.209,.413,.104)
    box(ink,0,-.202,-1.333,1.89,.097,.367)
    orb(ink,0,.105,-1.499,.277,.099,.046)
    box(paint,0,.164,.973,1.56,.547,.824,.201)
    box(cream,0,.166,1.393,1.42,.092,.034)
    for(const s of [-1,1]) {
      for(const [color,r,z] of [[cream,.208,-1.31],[ink,.164,-1.373],[0xffe272,.139,-1.402]])
        orb(color,s*.594,.19,z,r,r,.1)
      orb(white,s*.565,.23,-1.483,.055)
      for(const z of [-.837,.814]) orb(paint,s*.855,.049,z,.337,.285,.473)
      orb(paint,s*.59,.326,.976,.299,.228,.47)
      orb(cream,s*.59,.327,1.392,.143,.138,.077)
      orb(0xff2e2f,s*.59,.327,1.437,.1,.1,.05)
      orb(cream,s*1.078,.014,0,.063,.151,.158)
    }
  } else {
    // Swept split wings and a long centre fairing.
    box(ink,0,-.185,-1.298,2.21,.119,.477)
    box(paint,0,-.079,-1.346,2.205,.111,.428)
    orb(paint,0,.119,-.846,.506,.261,.773).rotation.x=-.192
    orb(cream,0,.158,-.846,.104,.247,.758).rotation.x=-.192
    for(const s of [-1,1]) {
      box(paint,1.038*s,.014,-1.376,.165,.394,.407).rotation.z=s*.237
      box(cream,.743*s,-.009,-1.372,.189,.038,.37)
      const yaw=-s*.41
      box(ink,s*.499,.29,.958,.16,.57,.193).rotation.x=.25
      box(paint,s*.735,.535,1.041,.982,.18,.56).rotation.y=yaw
      box(cream,s*.824,.637,1.097,.146,.028,.539).rotation.y=yaw
      put(cone,paint,s*.915,.67,1.136,.134,.68,.317).rotation.z=-s*.56
      orb(ink,s*.565,.305,1.104,.211,.212,.309)
      orb(0x20e6ff,s*.565,.305,1.362,.139,.139,.072)
      orb(white,s*.565,.305,1.402,.072,.072,.058)
    }
  }
}

// Opponents retain V0.0.3 helmets in shared, low-tessellation draw batches.
export function finishRival(shell) {
  decorate(shell,0)
  const {orb}=tools(shell)
  orb(0x092441,0,.987,-.207,.502,.295,.432)
  orb(0x155487,0,1.057,-.229,.496,.211,.426)
  orb(0x408ab5,0,1.118,-.257,.451,.110,.384)
  for(const s of [-1,1]) {
    orb(ink,.475*s,.949,-.034,.064,.123,.12)
    orb(cream,.51*s,.949,-.034,.045,.071,.069)
    orb(0xc2fbff,-.092+s*.054,1.105,-.607,.04,.062,.02).rotation.z=-.4
  }
}

let template
const base=()=>template ??= kart(new Group())
function makeBody(id) {
  const shell=base().shell.clone()
  // Replace the R1 crash-test helmet; no other part sits above this height.
  for(const part of [...shell.children]) if(part.position.y>.9) shell.remove(part)
  decorate(shell,id)
  const body=new Group()
  body.add(batch(shell,'paint',false),batch(shell,'trim',false))
  return body
}

// Bounded lazy caches. Paint varies with one material uniform, no mesh rebuilds.
const heads=[], shells=[]
const face=id=>heads[id] ??= makeHead(id)
const shape=id=>shells[id] ??= makeBody(id)
export function customKart() {
  const chassis=new Group()
  const skin=face(0).clone()
  const [enamel,trim]=shape(0).children.map(part=>part.clone())
  enamel.material=enamel.material.clone()
  chassis.add(enamel,trim,skin)
  chassis.customize=({character,body,color})=>{
    skin.geometry=face(character).geometry
    const components=shape(body).children
    enamel.geometry=components[0].geometry
    trim.geometry=components[1].geometry
    enamel.material.color.set(colors[color])
  }
  chassis.customize({character:0,body:0,color:0})
  return chassis
}

// Generate all picker icons in a single off-screen pass on the current context.
// The square cells use the same geometry as the selectable racing models.
let icons
export function previews(renderer) {
  if(icons) return icons
  const scene=new Scene()
  const camera=new OrthographicCamera(0,4,2,0,.01,20)
  camera.position.z=5
  const key=new DirectionalLight(0xfff8f0,2.3)
  key.position.set(-4,7,6)
  scene.add(new HemisphereLight(white,0xb8cefe,2.28),key)
  for(let i=0;i<4;i++) {
    const actor=face(i).clone()
    actor.rotation.y=Math.PI
    actor.scale.setScalar(i===0?.635:.69)
    actor.position.set(i+.5,1.5-(i===0?1.33:1.18)*actor.scale.y,0)
    scene.add(actor)
  }
  const tire=batch(base().wheels[0])
  for(let i=0;i<3;i++) {
    const car=shape(i).clone()
    const enamel=car.children[0]
    enamel.material=enamel.material.clone()
    enamel.material.color.set(colors[[0,3,4][i]])
    for(let j=0;j<4;j++) {
      const wheel=tire.clone()
      wheel.position.set(j%2?.87:-.87,-.209,j<2?-.86:.86)
      car.add(wheel)
    }
    car.rotation.set(.48,2.29,0)
    car.scale.setScalar(.246)
    car.position.set(i+.5,.493,0)
    scene.add(car)
  }

  const size=156,w=4*size,h=2*size
  const target=new WebGLRenderTarget(w,h)
  target.texture.colorSpace=SRGBColorSpace
  const pixels=new Uint8Array(w*h*4)
  const old=renderer.getRenderTarget()
  const clear=renderer.getClearColor(new Color()),alpha=renderer.getClearAlpha()
  try {
    renderer.setRenderTarget(target)
    renderer.setClearColor(0x000000,0)
    renderer.render(scene,camera)
    renderer.readRenderTargetPixels(target,0,0,w,h,pixels)
  } finally {
    renderer.setRenderTarget(old)
    renderer.setClearColor(clear,alpha)
    target.dispose()
    tire.geometry.dispose()
    tire.material.dispose()
    for(const obj of scene.children) if(obj.isGroup) obj.children[0].material.dispose()
  }
  const tile=document.createElement('canvas')
  tile.width=tile.height=size
  const ctx=tile.getContext('2d'),image=ctx.createImageData(size,size)
  function icon(col,row) {
    for(let y=0;y<size;y++) {
      const from=4*((size*(row+1)-1-y)*w+col*size)
      image.data.set(pixels.subarray(from,from+4*size),y*4*size)
    }
    ctx.putImageData(image,0,0)
    return tile.toDataURL()
  }
  return icons={characters:characters.map((_,i)=>icon(i,1)),bodies:bodies.map((_,i)=>icon(i,0))}
}
