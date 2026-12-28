// Reuse the R1 shell and wheels. Split the opponents' paint from fixed trim
// so the whole field can share geometry without tinting tires or visors.
import {
  Group, Mesh, Color,
  Object3D, Matrix4, InstancedMesh, Frustum, Sphere, DynamicDrawUsage,
  MeshBasicMaterial, PlaneGeometry, CanvasTexture, SRGBColorSpace
} from 'three'
import { batch, customKart, finishRival } from './models.mjs'
import { kart } from './scene.mjs'
import { animateImpact } from './hit-view.mjs'
import { createEffects } from './kart-effects.mjs'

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
const colors=[0x00aee9,0x902edd,0x19b75b,0xffbe0b,0xdd317d,0x1153d6,0x2dc7b0].map(c=>new Color(c))

function createField(scene,shell,wheel,shade) {
  finishRival(shell)
  function instances(mesh,count=7) {
    const group=new InstancedMesh(mesh.geometry,mesh.material,count)
    group.frustumCulled=false // per-kart rejection below, before uploading transforms
    group.instanceMatrix.setUsage(DynamicDrawUsage)
    scene.add(group)
    return group
  }
  const paint=instances(batch(shell,'paint'))
  const trim=instances(batch(shell,'trim'))
  const wheels=instances(batch(wheel,'trim'),28)
  const shadow=instances(shade)
  shadow.material=shade.material.clone()
  const batches=[paint,trim,wheels,shadow]
  const hull=new Object3D(), part=new Object3D(), pad=new Object3D()
  pad.scale.copy(shade.scale)
  const frustum=new Frustum(), vp=new Matrix4(), bounds=new Sphere()
  bounds.radius=2.4

  // Player looks reuse cached geometry. Only active human rivals need custom meshes.
  const guests=[], hidden=new Matrix4().makeScale(0,0,0)
  function show(driver,track,cars,seconds,rivals,camera,effects,rows) {
    let count=0
    if(camera) {
      camera.updateMatrixWorld()
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    }
    for(const mesh of guests) if(mesh) mesh.visible=false
    const total=rivals ? rivals.length : cars-1
    for(let i=0;i<total;i++) {
      const rival=rivals?.[i]
      let p
      if (rival) {
        if (rival.finished) continue
        hull.position.copy(rival.body.position)
        hull.quaternion.copy(rival.body.quaternion)
        bounds.center.copy(hull.position)
        if(camera && !frustum.intersectsSphere(bounds)) continue
        // A car tucked under the boom would hide the player's kart.
        part.position.subVectors(hull.position,driver.body.position)
        part.quaternion.copy(driver.body.quaternion).invert()
        part.position.applyQuaternion(part.quaternion)
        if (part.position.z>2.7 && Math.abs(part.position.x)<1.9) continue
        p=track.at(rival.state.s)
        if(rival.state.upper)p.y+=4.8
      } else {
        // Synthetic load only in the free-drive performance panel.
        const row=Math.floor(i/3)
        const lateral=(i===6?0:(i%3-1)*3.38)+Math.sin(seconds*1.5+i)*.48
        p=track.at(driver.state.s+6.7+row*5.75+Math.cos(seconds+i*2.4),lateral)
        hull.position.set(p.x,p.y+.548,p.z)
        hull.rotation.set(Math.atan(p.slope),p.yaw,0,'YXZ')
      }
      const hit=rival && rows?.find(row=>row.driver===rival)
      animateImpact(hit,hull)
      hull.updateMatrix()
      if (rival?.look) {
        if(!guests[i]) {guests[i]=customKart();scene.add(guests[i])}
        const model=guests[i]
        if(model.look!==rival.look) {model.customize(rival.look);model.look=rival.look}
        model.position.copy(hull.position)
        model.quaternion.copy(hull.quaternion)
        model.visible=true
        model.act(seconds,rival.state)
      }
      paint.setMatrixAt(count,rival?.look?hidden:hull.matrix)
      paint.setColorAt(count,colors[i])
      trim.setMatrixAt(count,rival?.look?hidden:hull.matrix)
      for (let j=0;j<4;j++) {
        if (rival) {
          rival.car.updateWheelTransform(j)
          const w=rival.car.getWheelTransformWorld(j)
          part.scale.x=[9,11,13].includes(rival.look?.body)?1.37:1
          part.position.copy(w.position)
          part.quaternion.copy(w.quaternion)
          animateImpact(hit,part)
          part.updateMatrix()
        } else {
          part.matrix.makeTranslation(j%2?.87:-.87,-.208,j<2?-.86:.86).premultiply(hull.matrix)
        }
        wheels.setMatrixAt(4*count+j,part.matrix)
      }
      pad.position.set(hull.position.x,p.y+.022,hull.position.z)
      pad.rotation.set(Math.atan(p.slope),p.yaw,0,'YXZ')
      pad.updateMatrix()
      shadow.setMatrixAt(count,pad.matrix)
      if(rival) effects.emit(hull,rival.state,seconds)
      count++
    }
    for(const mesh of batches) {
      mesh.count=mesh===wheels?4*count:count
      mesh.visible=!!count
      if(count) mesh.instanceMatrix.needsUpdate=true
    }
    if(count) paint.instanceColor.needsUpdate=true
  }
  return show
}

export function createKarts(scene) {
  const {shell,wheels,shade}=kart(new Group())
  const chassis=customKart()
  const tire=batch(wheels[0])
  const localWheels=wheels.map(()=>tire.clone())
  chassis.add(badge())
  scene.add(chassis,...localWheels,contact(shade))
  const effects=createEffects(scene)
  // Two short strips per sample. Recycle a single draw call on snow and sand.
  const tracks=new InstancedMesh(new PlaneGeometry(.17,1.08),
    new MeshBasicMaterial({color:0x213257,transparent:true,opacity:.31,depthWrite:false}),44)
  tracks.name="tread"
  tracks.frustumCulled=false
  tracks.visible=false
  scene.add(tracks)
  const stamp=new Object3D()
  let lastTrack,head=0,previous=-100,when=-100
  function tread(track,k,t,menu){
    if(menu||track!==lastTrack||t<when||k.rescue||t-when>1.1){
      head=0
      tracks.count=0
      previous=-100
      lastTrack=track
    }
    tracks.visible=!menu&&tracks.count>0
    if(menu||!k.grounded||k.speed<6||Math.abs(k.s-previous)<.92||
      !(k.drifting||k.surface==='ice'||k.surface==='quicksand'))return
    previous=k.s
    when=t
    for(const dx of [-.87,.87]){
      const p=track.at(k.s-.86,k.offset+dx)
      if(k.upper)p.y+=4.8
      stamp.position.set(p.x,p.y+.052,p.z)
      stamp.rotation.set(Math.atan(p.slope)-Math.PI/2,p.yaw,0,'YXZ')
      stamp.updateMatrix()
      tracks.setMatrixAt(head,stamp.matrix)
      head=(head+1)%44
      tracks.count=Math.min(44,tracks.count+1)
    }
    tracks.instanceMatrix.needsUpdate=true
  }
  let field
  function pose(driver,track,cars,seconds,menu,portrait,rivals=null,camera=null,rows=null) {
    const {body,car,state}=driver
    for(const w of localWheels) w.scale.x=chassis.userData.wide?1.37:1
    chassis.act(seconds,state)
    if (menu) {
      // Keep the preview above the selected course, including bridge and hill grades.
      // The menu camera uses this same road anchor (s=32).
      const p=track.at(32,portrait?.08:1.92)
      const yaw=p.yaw+2.44, pitch=Math.atan(p.slope)
      chassis.rotation.set(pitch,yaw,0,'XYZ')
      chassis.position.set(p.x,p.y+.549,p.z)
      for (let i=0;i<4;i++) {
        const wheel=localWheels[i]
        wheel.position.set(i%2?.87:-.87,-.209,i<2?-.86:.86)
        wheel.position.applyQuaternion(chassis.quaternion).add(chassis.position)
        wheel.quaternion.copy(chassis.quaternion)
        if(i<2) wheel.rotateY(-.18)
      }
      shade.position.set(p.x,p.y+.018,p.z)
      shade.rotation.set(pitch,yaw,0,'XYZ')
      shade.material.opacity=.56
    } else {
      chassis.position.copy(body.position)
      chassis.quaternion.copy(body.quaternion)
      const hit=rows?.find(row=>row.driver===driver)
      animateImpact(hit,chassis,driver)
      localWheels.forEach((mesh,i)=>{
        car.updateWheelTransform(i)
        const w=car.getWheelTransformWorld(i)
        mesh.position.copy(w.position)
        mesh.quaternion.copy(w.quaternion)
        animateImpact(hit,mesh,driver)
      })
      const p=track.at(state.s)
      if(state.upper)p.y+=4.8
      shade.position.set(body.position.x,p.y+.022,body.position.z)
      shade.rotation.set(Math.atan(p.slope),p.yaw,0,'YXZ')
      shade.material.opacity=Math.max(.08,.43-(chassis.position.y-p.y-.56)*.28)
    }
    tread(track,state,seconds,menu)
    if(!menu) effects.emit(chassis,state,seconds)
    if(!field && !menu && (rivals ? rivals.length : cars>1)) field=createField(scene,shell,wheels[0],shade)
    if(field) field(driver,track,menu?1:cars,seconds,menu?null:rivals,camera,effects,rows)
    effects.flush()
  }
  pose.customize=chassis.customize
  return pose
}
