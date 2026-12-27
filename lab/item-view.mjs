// Item visuals are driven by race time and track coordinates only. No physics
// or pickup state is owned here. Share each model and particle batch across racers.
import {
  CircleGeometry, Color, ConeGeometry, CylinderGeometry, DynamicDrawUsage,
  Float32BufferAttribute, Frustum, InstancedMesh, Matrix4, MeshBasicMaterial,
  MeshLambertMaterial, Object3D, OctahedronGeometry, Quaternion, RingGeometry,
  Shape, ShapeGeometry, Sphere, SphereGeometry, TorusGeometry, Vector3
} from 'three'
import { hitProgress } from './hit-view.mjs'
import { itemRules } from './items.mjs'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const pi=Math.PI, ink=0x172658, cream=0xfffbea, yellow=0xffde18, orange=0xff850c
const aqua=0x21ebff, blue=0x0866fd, red=0xff2739

// Bake trim into vertex colors once, keeping each multicolor prop in one draw.
function model(build) {
  const parts=[]
  function add(geometry,color,x,y,z,w=1,h=1,d=1) {
    const g=geometry.index ? geometry.toNonIndexed() : geometry.clone()
    g.deleteAttribute('uv')
    const c=new Color(color), array=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<array.length;i+=3) c.toArray(array,i)
    g.setAttribute('color',new Float32BufferAttribute(array,3))
    parts.push(g)
    return g.scale(w,h,d).translate(x,y,z)
  }
  build(add)
  return mergeGeometries(parts)
}

function parcel() {
  return model(add=>{
    add(new RoundedBoxGeometry(1.31,1.31,1.26,1,.18),0x1dcdea,0,0,0)
    add(new RoundedBoxGeometry(1.24,1.24,.15,1,.07),0x9fffff,0,0,.591)
    add(new RoundedBoxGeometry(1.13,1.13,.12,1,.06),0x5330cf,0,0,.626)
    const mark=new Shape()
    mark.moveTo(-.31,.17)
    mark.bezierCurveTo(-.31,.54,.31,.59,.31,.21)
    mark.bezierCurveTo(.31,.02,.10,.025,.10,-.12)
    mark.lineTo(-.105,-.12)
    mark.bezierCurveTo(-.105,.11,.1,.08,.1,.22)
    mark.bezierCurveTo(.1,.33,-.11,.32,-.11,.17)
    const hook=new ShapeGeometry(mark,6)
    const dot=new CircleGeometry(.117,12)
    for(const [color,y,z] of [[0x220f74,-.045,.7],[yellow,0,.72]]) {
      add(hook,color,0,y,z)
      add(dot,color,0,y-.31,z)
    }
    for(const side of [-1,1])
      add(new CircleGeometry(.1,4),cream,.398*side,-.28*side,.709,.66,1.28)
  })
}

function emblem(team) {
  const diamond=team==='red'
  const face=new CircleGeometry(1,diamond?4:20)
  return model(add=>{
    const r=diamond?1:.84
    add(face,ink,0,0,0,r,r)
    add(face,cream,0,0,.025,r*.9,r*.9)
    add(face,diamond?red:blue,0,0,.05,r*.77,r*.77)
    add(face,cream,0,0,.075,r*.29,r*.29)
  })
}

function props(scene) {
  const batches=[]
  function batch(name,geo,max,material=new MeshBasicMaterial({vertexColors:true})) {
    const mesh=new InstancedMesh(geo,material,max)
    mesh.name=name
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.frustumCulled=false // frustum and range checks below are per object
    batches.push(mesh)
    scene.add(mesh)
    return mesh
  }
  const lit=new MeshLambertMaterial({vertexColors:true})
  const glow=new MeshBasicMaterial()
  const ball=new SphereGeometry(1,10,7)
  const box=batch('parcel',parcel(),32)
  const signs={red:batch('red',emblem('red'),4),blue:batch('blue',emblem('blue'),4)}
  const banana=batch('banana',model(add=>{
    for(let i=0;i<4;i++){
      add(ball,0xffc500,0,.087,.354,.187,.086,.452).rotateY(i*pi/2+.6)
      add(ball,0xfff48d,0,.14,.354,.14,.072,.395).rotateY(i*pi/2+.6)
    }
    add(new CylinderGeometry(.096,.303,.57,9),yellow,0,.38,0)
    add(new CylinderGeometry(.078,.11,.119,9),0x774120,0,.68,0)
    for(const i of [-1,1]) add(ball,ink,.083*i,.36,.195,.034,.064,.033)
  }),64,lit)
  const rocket=batch('rocket',model(add=>{
    add(new CylinderGeometry(.28,.25,.95,10),cream,0,0,0)
    add(new ConeGeometry(.31,.51,10),red,0,.71,0)
    add(new CylinderGeometry(.31,.32,.22,10),ink,0,-.42,0)
    add(new CylinderGeometry(.32,.32,.1,10),orange,0,-.25,0)
    for(let i=0;i<3;i++) add(ball,red,.31,-.284,0,.197,.359,.08).rotateY(i*pi*2/3)
    add(ball,orange,0,-.67,0,.218,.33,.218)
    add(ball,yellow,0,-.79,0,.148,.45,.148)
  }).rotateX(-pi/2),16,lit)
  const water=batch('water',model(add=>{
    add(ball,0x00a7ff,0,0,0,.47,.5,.47)
    add(ball,cream,-.161,.184,.387,.108,.089,.048)
    add(new CylinderGeometry(.14,.035,.24,8),aqua,0,.523,0)
    add(ball,yellow,0,.445,0,.124,.08,.124)
  }),16,lit)
  // Bake each silhouette into a single instanced draw. A storm reuses the
  // same geometry in flight and above the affected kart.
  const ice=batch('ice',model(add=>{
    add(new OctahedronGeometry(.65),aqua,0,0,0)
    for(let i=0;i<6;i++){
      add(new ConeGeometry(.15,.62,5),i%2?cream:0x77adff,0,.5,0).rotateZ(i*pi/3)
    }
    add(new OctahedronGeometry(.32),cream,0,0,.45)
  }),72)
  const cloud=batch('cloud',model(add=>{
    add(ball,0x505898,0,0,0,1,.54,.56)
    add(ball,0x9296cd,-.12,.27,0,.57,.58,.48)
    for(const i of [-1,1]) {
      add(ball,0x777db7,.73*i,.05,0,.46,.43,.39)
      add(ball,ink,.33*i,0,.513,.056,.124,.052)
    }
    add(new ConeGeometry(.14,.41,4),yellow,0,-.61,.25).rotateZ(.23)
  }),24)
  const tornado=batch('tornado',model(add=>{
    for(let i=0;i<5;i++) {
      const radius=.2+i*.19
      const swirl=new TorusGeometry(radius,.105+i*.017,4,16,pi*1.84)
      swirl.rotateX(-pi/2)
      add(swirl,i%2?0xb573ff:0xe8d3ff,0,.44*i,0).rotateZ(.11).rotateY(i*.9)
    }
  }),24)
  const fire=batch('fire',ball,72,glow)
  const shadow=batch('shadow',new CircleGeometry(1,12).rotateX(-pi/2),96,
    new MeshBasicMaterial({color:ink,transparent:true,opacity:.31,depthWrite:false}))
  const particle=batch('particle',new OctahedronGeometry(1),320,glow)
  const ring=batch('ring',new TorusGeometry(1,.026,4,32).rotateX(-pi/2),80,glow)
  const wave=batch('splash',new RingGeometry(.903,1,32).rotateX(-pi/2),16,
    new MeshBasicMaterial({color:0x3bdffd,transparent:true,opacity:.59,depthWrite:false}))
  const bubble=batch('bubble',new SphereGeometry(1,16,9),16,
    new MeshBasicMaterial({transparent:true,opacity:.19,depthWrite:false}))
  const part=new Object3D(), center=new Vector3(), q=new Quaternion()
  const vp=new Matrix4(), frustum=new Frustum(), bounds=new Sphere()
  const color=new Color()
  function stamp(mesh,x,y,z,w=1,h=w,d=w,rotation=null,tint=null) {
    if(mesh.count>=mesh.instanceMatrix.count) return
    part.position.set(x,y,z)
    part.scale.set(w,h,d)
    if(rotation) part.quaternion.copy(rotation)
    else part.quaternion.identity()
    part.updateMatrix()
    mesh.setMatrixAt(mesh.count,part.matrix)
    if(tint!==null) mesh.setColorAt(mesh.count,color.setHex(tint))
    mesh.count++
  }
  function visible(p,range,radius) {
    bounds.center.copy(p)
    bounds.center.y+=1
    bounds.radius=radius
    return bounds.center.distanceToSquared(eye.position)<range*range && frustum.intersectsSphere(bounds)
  }
  const boxPositions=new WeakMap()
  let eye
  function draw(race,t,camera,track) {
    for(const batch of batches) batch.count=0
    eye=camera
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    const player=(race.me||race.rows[0]).driver.body
    const inverse=q.copy(player.quaternion).invert()
    // Match the chase camera's blind spot so that a passed prop or opponent
    // does not briefly cover the player's kart.
    function behind(p,clearance=2.7) {
      center.subVectors(p,player.position).applyQuaternion(inverse)
      return center.z>clearance && Math.abs(center.x)<1.9
    }
    for(const b of race.items.boxes) {
      if(b.cooldown>0) continue
      if(!boxPositions.has(b)) boxPositions.set(b,track.at(b.s,b.offset))
      const p=boxPositions.get(b)
      if(!visible(p,96,1.4) || behind(p,.4)) continue
      const phase=2.9*t+b.offset*.52
      part.rotation.set(.21,.42*Math.sin(phase),.13*Math.cos(phase))
      part.quaternion.premultiply(camera.quaternion)
      stamp(box,p.x,p.y+1.18+.106*Math.sin(phase),p.z,1,1,1,part.quaternion)
      part.rotation.set(Math.atan(p.slope),p.yaw,0,'YXZ')
      stamp(shadow,p.x,p.y+.039,p.z,.72,1,.62,part.quaternion)
    }
    function rain(x,y,z,w) {
      stamp(cloud,x,y,z,w,w,w,camera.quaternion)
      for(let i=0;i<10;i++) {
        const u=(4*t+i*.27)%1
        stamp(particle,x+w*Math.sin(i*4.5),y-w*(.27+1.4*u),z+w*.34*Math.cos(i),.034,.17,.034,null,aqua)
      }
    }
    for(const o of race.items.objects) {
      const p=track.at(o.s,o.offset)
      if(o.upper)p.y+=4.8
      const {x,y,z}=p
      const u=1-o.life/o.duration
      const splash=o.type==='splash', gust=o.type==='gust', landing=o.type==='landing'
      const broken=o.type==='shieldBreak'||o.type==='teamBreak'
      if(!visible(p,68,splash||landing?itemRules.water.radius+1:5) || (!(splash||broken||gust) && behind(p))) continue
      part.rotation.set(Math.atan(p.slope),p.yaw,0,'YXZ')
      if(o.type==='banana') {
        const ready=o.duration-o.life>=itemRules.banana.arm
        const w=ready ? 1.15 : .85
        stamp(banana,x,y+(ready?.04:.34),z,w,w,w,part.quaternion)
        stamp(shadow,x,y+.036,z,.48,1,.48,part.quaternion)
        stamp(ring,x,y+.055,z,1.05,1.05,1.05,part.quaternion,ready?orange:cream)
      } else if(o.type==='rocket' || o.type==='ice') {
        const frozen=o.type==='ice'
        if(o.target) {
          const to=o.target.driver.state, delta=to.s-o.s
          const gap=delta-track.length*Math.round(delta/track.length)
          part.rotation.y-=Math.atan2(to.offset-o.offset,gap)
        }
        const h=y+1.1+.23*Math.sin(t*11)
        if(frozen) stamp(ice,x,h,z,1,1,1,camera.quaternion)
        else stamp(rocket,x,h,z,1,1,1,part.quaternion)
        for(let i=1;i<=6;i++) {
          const w=.21-i*.026, tail=1.1+i*.38
          stamp(particle,x+tail*Math.sin(p.yaw),h+.19*Math.sin(i+t*16),z+tail*Math.cos(p.yaw),
            w,w,w*2,null,i%2?cream:frozen?aqua:orange)
        }
      } else if(o.type==='cloud') {
        rain(x,y+2.8+.11*Math.sin(t*7),z,1.26)
      } else if(o.type==='tornado') {
        part.rotation.set(0,t*9,0)
        stamp(tornado,x,y+.23,z,1.25,1.25,1.25,part.quaternion)
        for(let i=0;i<8;i++) {
          const a=t*8+i, r=.52+i*.14
          stamp(particle,x+r*Math.cos(a),y+.37+i*.27,z+r*Math.sin(a),.12,.08,.25,null,i%2?cream:0xa77aff)
        }
      } else if(o.type==='water') {
        stamp(water,x,y+.7+14*u*(1-u),z,1,1,1,camera.quaternion)
        stamp(shadow,x,y+.05,z,.4,1,.4,part.quaternion)
      } else if(landing) {
        const r=itemRules.water.radius
        stamp(ring,x,y+.16,z,r,r,r,part.quaternion,blue)
        stamp(ring,x,y+.17,z,r*(1-u),r*(1-u),r*(1-u),part.quaternion,aqua)
      } else if(splash || gust || broken || o.type==='frost' || o.type==='spark') {
        const radius=(splash?itemRules.water.radius:gust?itemRules.tornado.radius:broken?2.65:1.8)*Math.sqrt(u)
        if(splash) stamp(wave,x,y+.12,z,radius,1,radius,part.quaternion)
        const n=splash||gust?24:broken?16:10
        const hue=gust?0xbd81ff:o.type==='teamBreak'?0x55ff9c:o.type==='spark'?yellow:aqua
        for(let i=0;i<n;i++) {
          const a=i*2*pi/n+(gust?u*4:0), h=(splash?3:1.55)+Math.sin(i*23)*.82
          const w=(splash?.31:broken?.32:.19)*(1-u*.86)
          stamp(particle,x+Math.cos(a)*radius,y+.61+4*h*u*(1-u),z+Math.sin(a)*radius,
            w,w*2.3,w,broken?camera.quaternion:null,i%3===0?cream:hue)
        }
      }
    }
    for(const row of race.rows) {
      const {driver,team,shield,teamShield,hit,hitType,boost,superBoost}=row
      const body=driver.body, p=body.position
      const rival=body!==player
      if(driver.finished || !visible(p,80,3) || rival && behind(p)) continue
      const distance=center.copy(p).distanceTo(camera.position)
      if(team) {
        center.set(0,.08,1.622).applyQuaternion(body.quaternion).add(p)
        const r=rival?Math.max(.385,.021*distance):.28
        if(rival) center.set(p.x,p.y+2.1+r,p.z)
        stamp(signs[team],center.x,center.y,center.z,r,r,r,camera.quaternion)
      }
      if(distance>48) continue
      if(shield>0) {
        const tint=teamShield ? 0x4bff99 : aqua
        stamp(bubble,p.x,p.y+.47,p.z,1.95,1.84,2.16,body.quaternion,tint)
        part.rotation.set(.085*Math.sin(t*4),0,.13*Math.cos(t*4))
        stamp(ring,p.x,p.y+.93,p.z,1.94,1.94,1.94,part.quaternion,tint)
      }
      const u=hit>0 ? hitProgress(row) : 1
      if(hit>0 && hitType==='rocket') {
        const flash=Math.min(1,u*2.65)
        const burst=1.12*(1-flash)
        if(burst>0) for(let i=0;i<9;i++){
          const a=i*2*pi/9, r=.82+2.1*flash, h=.47+.38*Math.sin(i*36)+flash
          stamp(fire,p.x+r*Math.cos(a),p.y+h,p.z+r*Math.sin(a),burst,burst*1.3,burst,null,[orange,red,yellow][i%3])
        }
        for(let i=0;i<18;i++) {
          const a=i*2*pi/18, r=1.05+2.8*u, h=(3.7+1.7*Math.sin(i*47))*4*u*(1-u)
          const w=.16*(1-u)
          stamp(particle,p.x+r*Math.cos(a),p.y+h,p.z+r*Math.sin(a),w,w*3,w,null,i%2?yellow:orange)
        }
      } else if(hit>0 && hitType==='water') {
        const w=2.01+.085*Math.sin(t*9)
        const h=p.y+.63+.18*Math.sin(pi*u)
        stamp(bubble,p.x,h,p.z,w,4-w,w,body.quaternion,0x0080ff)
        stamp(ring,p.x,h,p.z,w,1,w,null,aqua)
        for(let i=0;i<11;i++){
          const a=i*2*pi/11+t*3, k=(i*.34+u)%1, r=1.4+.55*Math.sin(k*pi)
          stamp(particle,p.x+r*Math.cos(a),p.y+2.5*k,p.z+r*Math.sin(a),.11,.15,.11,null,i%2?cream:aqua)
        }
      } else if(hit>0 && hitType==='tornado') {
        part.rotation.set(0,t*10,0)
        stamp(tornado,p.x,p.y-.18,p.z,2.25,1.71,2.25,part.quaternion)
        for(let i=0;i<10;i++){
          const a=i*2*pi/10+t*11, r=.84+i*.18
          stamp(particle,p.x+r*Math.cos(a),p.y+i*.36,p.z+r*Math.sin(a),.21,.1,.36,null,i%2?cream:0xa77aff)
        }
      } else if(hit>0 && hitType==='banana') {
        for(let i=0;i<7;i++){
          const a=i*2*pi/7+t*6
          stamp(particle,p.x+1.24*Math.cos(a),p.y+1.85+.13*Math.sin(a),p.z+1.24*Math.sin(a),
            .23,.31,.15,camera.quaternion,i%2?yellow:cream)
        }
      } else if(hit>0 && hitType==='cloud') rain(p.x,p.y+2.55,p.z,1.23)
      else if(hit>0 && hitType==='ice') {
        stamp(bubble,p.x,p.y+.41,p.z,1.5,1.48,1.88,body.quaternion,0x7dd3ff)
        for(let i=0;i<7;i++) {
          const a=i*pi*2/7
          stamp(ice,p.x+Math.cos(a)*1.17,p.y+.44,p.z+Math.sin(a)*1.31,.48,.84,.48,camera.quaternion)
        }
      }
      if(boost>0) for(let i=0;i<(superBoost>0?16:10);i++) {
        const u=(4*t+.31*i)%1
        center.set((i%2?1:-1)*(1.065+.32*u),.135*(i%5)-.3,.87+2.64*u)
        center.applyQuaternion(body.quaternion).add(p)
        stamp(particle,center.x,center.y,center.z,.045,.078,.79*(1-u),body.quaternion,i%3?(superBoost>0?0xff368f:yellow):cream)
      }
    }
    for(const mesh of batches) {
      mesh.visible=mesh.count>0
      if(mesh.visible) {
        mesh.instanceMatrix.needsUpdate=true
        if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true
      }
    }
  }
  return { draw,hide(){for(const mesh of batches) mesh.visible=false} }
}

export function createItemView(scene,track) {
  let pool
  return (race,t,camera)=>{
    if(!race?.items) return pool?.hide()
    pool??=props(scene)
    pool.draw(race,t,camera,track)
  }
}
