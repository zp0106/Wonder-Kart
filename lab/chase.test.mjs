import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3, Euler, Quaternion, Scene, Raycaster } from 'three'
import { track } from './track.mjs'
import { meadow } from './meadow.mjs'
import { chase } from './chase.mjs'
import { createKarts } from './kart-view.mjs'
import { createDriver, tuning } from './driving.mjs'

// Project the centre, helmet, outer wheels and rear bumper. This checks the
// view frustum and ground clearance, not pixel-level scenery/HUD occlusion.
const probes = [[0,0,0],[0,1.45,0],[0,0,1.5]]
for (const x of [-1.08,1.08]) for (const z of [-.86,.86]) probes.push([x,-.50,z])
const formats = [[844,390],[390,844],[768,1024],[1366,768]]

function sampleView(aspect) {
  const camera = new PerspectiveCamera(51,aspect,.12,300)
  const follow = chase(camera,track,tuning.limit)
  const previous = new Quaternion()
  const peak = { minHeight:Infinity, ndcExtent:0, maxTurnDeg:0 }
  const point = new Vector3()
  function sample(driver, snap=false) {
    const {position,quaternion} = driver.body
    previous.copy(camera.quaternion)
    follow(driver,tuning.dt,snap)
    camera.updateMatrixWorld()
    const {x,y,z} = camera.position
    const clearance = y-track.nearest(x,z).y
    assert.ok(clearance>1.8 && clearance<8)
    peak.minHeight = Math.min(peak.minHeight,clearance)
    if (!snap) {
      const turn = previous.angleTo(camera.quaternion)*180/Math.PI
      peak.maxTurnDeg = Math.max(peak.maxTurnDeg,turn)
      assert.ok(turn<3, 'angular jump '+turn)
    }
    for (const p of probes) {
      point.fromArray(p).applyQuaternion(quaternion).add(position).project(camera)
      const extent = Math.max(Math.abs(point.x),Math.abs(point.y))
      assert.ok(extent<1 && Math.abs(point.z)<1, 'off screen '+point.toArray())
      peak.ndcExtent = Math.max(peak.ndcExtent,extent)
    }
  }
  return { sample, camera, peak }
}

test('031–034 | projection through bends, elevation and loop seam on synthetic centreline', () => {
  const body = { position:new Vector3(), quaternion:new Quaternion() }
  const pose = {body,state:{speed:tuning.limit}}
  const angles = new Euler()
  for (const [w,h] of formats) {
    const view = sampleView(w/h)
    for (let i=0; i*tuning.limit*tuning.dt < track.length+10; i++) {
      const p=track.at(i*tuning.limit*tuning.dt)
      body.position.set(p.x,p.y+.55,p.z)
      body.quaternion.setFromEuler(angles.set(Math.atan(p.slope),p.yaw,0,'YXZ'))
      view.sample(pose,i===0)
    }
    console.log(w,h,'synthetic path',view.peak)
  }
})

test('033 | FOV responds gradually to speed and returns after braking', () => {
  const d=createDriver(track)
  const {camera,sample}=sampleView(844/390)
  sample(d,true)
  const rest=camera.fov
  for (let i=0;i<180;i++) {
    const old=camera.fov
    d.step({drive:true})
    sample(d)
    assert.ok(camera.fov>=old && camera.fov-old<.4)
  }
  const fast=camera.fov
  assert.ok(fast>rest+6 && fast<=rest+9)
  // Evaluate the camera ramp independently of boost physics.
  d.state.boost=.5
  for(let i=0;i<24;i++) sample(d)
  assert.ok(camera.fov>fast+2 && camera.fov<=fast+3.5)
  d.state.boost=0
  for (let i=0;i<180;i++) {
    d.step({brake:true})
    sample(d)
  }
  assert.ok(Math.abs(camera.fov-rest)<.1)
  console.log('FOV degrees rest, fast, stopped',rest,fast,camera.fov)
})

test('034–035 | real rigid-body jump and recovery after a fall, repeated aspect swaps', () => {
  const d=createDriver(track)
  d.reset(300)
  const views=formats.map(([w,h])=>sampleView(w/h))
  let air=0, landed=false
  for (let i=0;i<300;i++) {
    d.step({drive:true})
    if (!d.state.grounded) air++
    if (d.state.landing) landed=true
    for (const v of views) v.sample(d,i===0)
  }
  assert.ok(air>30 && landed)
  d.body.position.y=-8
  d.step()
  assert.equal(d.state.rescue,'跌落救援')
  const fresh=sampleView(844/390)
  for (const view of views) {
    for (const [w,h] of [...formats,...formats]) {
      for (const v of [fresh,view]) {
        v.camera.aspect=w/h
        v.camera.updateProjectionMatrix()
        v.sample(d,true)
      }
      assert.ok(view.camera.position.distanceTo(fresh.camera.position)<1e-6)
      assert.ok(view.camera.quaternion.angleTo(fresh.camera.quaternion)<1e-6)
    }
  }
  for(let i=0;i<60;i++) {
    d.step()
    for(const v of views) v.sample(d)
  }
  console.log('airborne steps',air,'recovered s(m)',d.state.s,'stopped camera y(m)',fresh.camera.position.y)
})

test('034 | backing against the rail keeps the driver visible through roadside flags', () => {
  // Only the start banner needs a 2D canvas. Use the actual geometry for all sight lines.
  const scene = new Scene()
  globalThis.document = { createElement: () => ({ getContext: () => ({
    fillRect(){}, beginPath(){}, moveTo(){}, lineTo(){}, fill(){}, strokeText(){}, fillText(){},
    measureText(){ return {width:10} }
  }) }) }
  try { meadow(scene,track) } finally { delete globalThis.document }
  scene.updateMatrixWorld(true)
  const d=createDriver(track)
  const views=formats.map(([w,h])=>sampleView(w/h))
  const corner=new Vector3()
  for(let i=0;i<280;i++) {
    d.step({reverse:true,steer:i<190?-1:0})
    for(const {sample,camera} of views) {
      sample(d,i===0)
      for(const x of [-1,0,1]) {
        corner.set(x,-1,-1).unproject(camera)
        assert.ok(corner.y>track.nearest(corner.x,corner.z).y, 'near plane cuts ground')
      }
    }
  }
  assert.ok(d.state.grass && d.state.offset>9.5)
  const ray=new Raycaster()
  let hidden=0
  for(const {camera} of views) {
    for(const h of [.15,.75,1]) {
      const target=new Vector3().copy(d.body.position)
      target.y+=h
      const line=target.sub(camera.position)
      ray.far=line.length()
      ray.set(camera.position,line.normalize())
      for(const hit of ray.intersectObjects(scene.children,false)) {
        hidden++
        assert.ok(hit.point.project(camera).z < -1, 'scenery blocks driver at '+hit.distance+' m')
      }
    }
  }
  assert.ok(hidden>0,'fixture must cover real foreground scenery')
  console.log('off-road sight lines cleared',hidden,'near planes',views.map(v=>v.camera.near))
})

test('race view uses rival world poses, clears the camera lane and isolates stress cars', () => {
  const scene=new Scene()
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})}
  let pose
  try { pose=createKarts(scene) } finally { delete globalThis.document }
  const player=createDriver(track)
  const rivals=Array.from({length:7},(_,i)=>{
    const rival=createDriver(track)
    rival.reset(8+i*4)
    return rival
  })
  const {camera,sample}=sampleView(844/390)
  function frame() {
    sample(player,true)
    pose(player,track,1,1,false,false,rivals,camera)
  }
  frame()
  const instances=scene.children.filter(m=>m.isInstancedMesh&&m.name!=="tread")
  const [effects,paint,trim,wheels,shadow]=instances
  const counts=()=>instances.map(m=>m.count)
  assert.deepEqual(counts(),[0,7,7,28,7])
  const coords=()=>[...paint.instanceMatrix.array.slice(0,16)]
  const before=coords()
  assert.ok(Math.abs(shadow.instanceMatrix.array[14]-before[14])<.001)
  assert.ok(shadow.instanceMatrix.array[5]<.02)
  player.reset(1)
  frame()
  assert.deepEqual(coords(),before)
  rivals[0].step({drive:true})
  rivals[0].step({drive:true})
  frame()
  assert.notDeepEqual(coords(),before)
  assert.ok(Math.abs(coords()[14]-rivals[0].body.position.z)<.001)
  const parts=[paint,trim,wheels,shadow]
  const triangles=parts.reduce((n,m)=>n+(m.geometry.index??m.geometry.attributes.position).count*m.count/3,0)
  console.log('7 visible rivals in',parts.length,'draw batches, triangles',triangles)
  rivals[1].finished=true
  rivals[2].reset(track.length-2.5)
  player.state.drifting=true
  player.state.slip=.16
  player.state.charge=1
  rivals[3].state.boost=.5
  rivals[3].state.thrust=1 // Active propulsion, not just unspent boost time.
  frame()
  assert.deepEqual(counts(),[22,5,5,20,5])
  assert.ok(effects.instanceMatrix.array.every(Number.isFinite))
  rivals[2].body.position.x=3
  frame()
  assert.deepEqual(counts(),[22,6,6,24,6])
  pose(player,track,8,2,false,false,[])
  assert.deepEqual(counts(),[16,0,0,0,0])
  pose(player,track,8,2,false,false)
  assert.deepEqual(counts(),[16,7,7,28,7])
  pose(player,track,8,2,true,false,rivals)
  assert.deepEqual(counts(),[0,0,0,0,0])
})
