// Use the R1 shell, axles and wheels. Bake solid colours into vertex buffers once
// so drawing another kart costs six small draws instead of dozens of parts.
import {
  Group, Mesh, TorusGeometry, MeshLambertMaterial, CylinderGeometry, SphereGeometry, Color,
  Float32BufferAttribute, MeshBasicMaterial, PlaneGeometry, CanvasTexture, SRGBColorSpace
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { kart } from './scene.mjs'

function batch(group, tint) {
  const parts = []
  for (const part of group.children) {
    part.updateMatrix()
    const geo = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone()
    geo.applyMatrix4(part.matrix)
    const color = part.material.color
    const c = tint && [0xff391a, 0xff2611].includes(color.getHex()) ? new Color(tint) : color
    const n = geo.attributes.position.count
    const array = new Float32Array(n*3)
    for (let i=0;i<n;i++) c.toArray(array,i*3)
    geo.setAttribute('color',new Float32BufferAttribute(array,3))
    geo.deleteAttribute('uv')
    parts.push(geo)
  }
  return new Mesh(mergeGeometries(parts), new MeshLambertMaterial({vertexColors:true}))
}
function finish(shell) {
  const ball = new SphereGeometry(1,24,12)
  const bar = new CylinderGeometry(1,1,1,12)
  function add(geo,color,x,y,z,w=1,h=1,d=1) {
    const mesh = new Mesh(geo,new MeshLambertMaterial({color}))
    mesh.position.set(x,y,z)
    mesh.scale.set(w,h,d)
    shell.add(mesh)
    return mesh
  }
  const part = (c,x,y,z,w,h,d,r=.04)=>add(new RoundedBoxGeometry(w,h,d,1,r),c,x,y,z)
  const ink=0x102343,white=0xfff9da,red=0xff391a
  part(ink,0,-.137,-1.385,1.91,.24,.31,.105)
  part(red,0,-.014,-1.4,1.83,.17,.27,.075)
  part(white,0,.344,-.91,.29,.021,.74,.01)
  part(white,0,.118,-1.361,.27,.265,.04)
  part(white,0,.022,-1.545,.29,.080,.018)
  add(ball,0x092441,0,.987,-.207,.502,.295,.432)
  add(ball,0x155487,0,1.057,-.229,.496,.211,.426)
  add(ball,0x408ab5,0,1.118,-.257,.451,.110,.384)
  add(new TorusGeometry(.297,.041,7,18),ink,0,.491,-.68).rotation.x=.35
  part(ink,0,.441,-.68,.56,.038,.06)
  part(ink,0,.428,-.34,.65,.53,.57,.17)
  // Hands, helmet pivots, twin running lights and stripes.
  for (const side of [-1,1]) {
    const s=side
    add(ball,red,.361*s,.42,-.41,.145,.175,.33).rotation.x=.22
    add(ball,white,.316*s,.499,-.635,.132,.125,.136)
    add(ball,ink,.475*s,.949,-.034,.064,.123,.12)
    add(ball,white,.51*s,.949,-.034,.045,.071,.069)
    part(ink,s*.485,.151,-1.336,.275,.156,.064)
    part(0xffeda5,s*.485,.164,-1.38,.218,.091,.034)
    part(white,s*.745,-.026,-1.54,.237,.044,.024)
    part(white,s*.42,.616,1.409,.27,.061,.014)
    part(ink,s*.531,-.044,1.46,.45,.154,.035)
    part(0xff3720,s*.531,-.03,1.492,.37,.091,.023)
    for(const z of [-.175,.035,.245]) part(white,s*1.097,-.015,z,.014,.25,.07).rotation.x=-.4
    add(bar,0xfbc130,s*.851,-.206,.47,.105,.17,.105)
  }
  for(let i=0;i<2;i++) add(ball,0xc2fbff,-.146+i*.108,1.105,-.607,.04,.062,.02).rotation.z=-.4
}
function badge() {
  const el=document.createElement('canvas')
  el.width=256; el.height=112
  const ctx=el.getContext('2d')
  ctx.fillStyle='#122345';ctx.fillRect(0,0,256,112)
  ctx.fillStyle='#fff6cd';ctx.font='italic 900 88px Arial,sans-serif'
  ctx.textAlign='center';ctx.fillText('WK',128,87)
  const map=new CanvasTexture(el)
  map.colorSpace=SRGBColorSpace
  const plate=new Mesh(new PlaneGeometry(.48,.18),new MeshBasicMaterial({map}))
  plate.position.set(0,-.063,1.477)
  return plate
}
function contact(shade) {
  shade.material = new MeshBasicMaterial({color:0x0d1835,transparent:true,opacity:.42,depthWrite:false})
  shade.scale.set(1.27,.009,1.77)
  return shade
}
export function createKarts(scene) {
  const {shell,wheels,shade}=kart(new Group())
  finish(shell)
  const chassis=batch(shell)
  const tire=batch(wheels[0])
  const localWheels=wheels.map(()=>tire.clone())
  chassis.add(badge())
  scene.add(chassis,...localWheels,contact(shade))
  const others=[]
  function extra(i) {
    if (!others[i]) {
      const group=new Group()
      const tint=[0x00aee9,0x902edd,0x19b75b,0xffbe0b,0xdd317d,0x1153d6,0x2dc7b0][i]
      const body=batch(shell,tint)
      body.position.y=.548
      group.add(body)
      for (let j=0;j<4;j++) {
        const wheel=tire.clone()
        wheel.position.set(j%2?.87:-.87,.34,j<2?-.86:.86)
        group.add(wheel)
      }
      const shadow=shade.clone()
      shadow.position.set(0,.02,0)
      group.add(shadow)
      scene.add(group)
      others.push(group)
    }
    return others[i]
  }
  function pose(driver,track,cars,seconds,menu,portrait) {
    const {body,car,state}=driver
    if (menu) {
      const yaw=2.44
      chassis.rotation.set(0,yaw,0)
      chassis.position.set(portrait?.08:1.92,.549,-32)
      for (let i=0;i<4;i++) {
        const wheel=localWheels[i]
        wheel.position.set(i%2?.87:-.87,-.209,i<2?-.86:.86)
        wheel.position.applyQuaternion(chassis.quaternion).add(chassis.position)
        wheel.rotation.set(0,yaw+(i<2?-.18:0),0)
      }
      shade.position.set(chassis.position.x,.018,-32)
      shade.rotation.set(0,yaw,0)
      shade.material.opacity=.56
    } else {
      chassis.position.copy(body.position)
      chassis.quaternion.copy(body.quaternion)
      localWheels.forEach((mesh,i)=>{
        car.updateWheelTransform(i)
        const w=car.getWheelTransformWorld(i)
        mesh.position.copy(w.position)
        mesh.quaternion.copy(w.quaternion)
      })
      const p=track.at(state.s)
      shade.position.set(body.position.x,p.y+.022,body.position.z)
      shade.rotation.set(Math.atan(p.slope),p.yaw,0,'YXZ')
      shade.material.opacity=Math.max(.08,.43-(body.position.y-p.y-.56)*.28)
    }
    for (let i=0;i<(menu?0:cars-1);i++) {
      const other=extra(i)
      const row=Math.floor(i/3)
      const lateral=(i===6?0:(i%3-1)*3.38)+Math.sin(seconds*1.5+i)*.48
      const p=track.at(state.s+6.7+row*5.75+Math.cos(seconds+i*2.4),lateral)
      other.position.set(p.x,p.y,p.z)
      other.rotation.set(Math.atan(p.slope),p.yaw,0,'YXZ')
    }
    others.forEach((o,i)=>{o.visible=!menu&&i<cars-1})
  }
  return pose
}
