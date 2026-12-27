import {panels,deck} from './forest.mjs'
import {stunt} from './stunt.mjs'
import {devices,contact} from './devices.mjs'
// Every kart uses the same four-wheel cannon-es RaycastVehicle as the R1 strip.
// Metres, radians, kilograms, seconds. +Y up, local -Z forward, +X right.
import { Body, Box, Cylinder, RaycastVehicle, Sphere, Trimesh, Vec3, World, Quaternion } from 'cannon-es'
import { driftSpec, driftControl, measureSlip } from './drift.mjs'
import { tune } from './motors.mjs'
import { spec } from './physics.mjs'
import { createRescue } from './rescue.mjs'

// Engine multipliers and extra m/s for item, nitro and super. Mini-boost uses driftSpec.
export const thrustSpec={
  2:{power:1.95, extraSpeed:7},
  3:{power:2.85, extraSpeed:9.3},
  4:{power:2.55, extraSpeed:11}
}

export const tuning = Object.freeze({
  dt: spec.dt, mass: spec.mass, radius: spec.radius, halfAxle: .87, halfBase: .86,
  drift: driftSpec, gravity: 9.81, limit: 32.5, reverseLimit: 6, engine: 1000, reverseEngine: 400,
  throttleRate: 7.2, throttleTaper: 4, brake: 15, coast: 1.2, stop: .18,
  steering: .31, steeringSpeedScale: .0039, steeringResponse: 11,
  downforce: .0075, linearDamping: .055, angularDamping: .68,
  spring: 52, rest: .26, travel: .18, rebound: 4.2, compression: 5.1, roll: .08,
  road: { grip: 6.2, highSpeedGrip: 5.1, power: 1, resistance: 0 },
  ice:{grip:2.3,highSpeedGrip:1.65,power:1,resistance:.004},
  roots:{grip:5,highSpeedGrip:4.5,power:.76,resistance:.18},
  quicksand:{grip:4.35,highSpeedGrip:3.9,power:.68,resistance:.21},
  puddle:{grip:5.4,highSpeedGrip:4.7,power:.98,resistance:.025},
  sand:{grip:4.8,highSpeedGrip:4,power:.84,resistance:.11},
  dirt: { grip: 4.9, highSpeedGrip: 4.1, power: .94, resistance: .035 },
  wet: { grip: 3.2, highSpeedGrip: 2.35, power: .87, resistance: .09 },
  grass: { grip: 2.5, highSpeedGrip: 1.8, power: .60, resistance: .34 },
  wallFriction: .04, restitution: .12, floorSpan: .75, barrierSpan: 3,
  impactThreshold: 1.2, landingThreshold: 1.1
})

const ground = 1, solid = 2
// Suspension rays only hit the track. The chassis still collides with fences
// and bollards, so a front wheel cannot pull the kart up the side of a wall.
class KartWorld extends World {
  rayTest(from, to, result) {
    return this.raycastClosest(from, to, { collisionFilterMask: ground, skipBackfaces: true }, result)
  }
}

function scenery(world, track, t) {
  const n = Math.ceil(track.length / t.floorSpan)
  // Bound both the suspension rays and underbody contact checks to short
  // sections. Adjacent sections share the same sampled edge vertices.
  if(track.id==='forest'){
    let v=[],indices=[]
    function flush(){
      if(indices.length)world.addBody(new Body({shape:new Trimesh(v,indices),collisionFilterGroup:ground}))
      v=[];indices=[]
    }
    panels(track,(a,b,l,r,h)=>{
      const i=v.length/3
      for(const s of [a,b])for(const x of [l,r]){
        const p=track.at(s,x)
        v.push(p.x,p.y+h,p.z)
      }
      indices.push(i,i+1,i+2,i+2,i+1,i+3)
      if(indices.length>=192)flush()
    })
    flush()
  }else for (let base = 0; base < n; base += 32) {
    const width = Math.min(32, n-base)
    const vertices = [], triangles = []
    for (let i = 0; i <= width; i++) {
      for (const edge of [-track.rail, track.rail]) {
        const p = track.at(((base+i)%n) * track.length / n, edge)
        vertices.push(p.x, p.y, p.z)
      }
      const j = i * 2
      if (i < width) triangles.push(j, j+1, j+2, j+2, j+1, j+3)
    }
    world.addBody(new Body({ shape:new Trimesh(vertices, triangles), collisionFilterGroup: ground }))
  }
  const count = Math.ceil(track.length / t.barrierSpan)
  // Group adjacent pieces into short rigid sections, keeping the number of
  // broadphase bodies small. Overlapping ends leave no gap at the seam.
  for (const side of [-1,1]) {
    let section
    const edge = i => track.at(i * track.length / count, side * track.rail)
    for (let i = 0; i < count; i++) {
      const a = edge(i), b = edge(i+1)
      if (i % 8 === 0) {
        section = new Body({position:new Vec3(a.x,a.y,a.z), collisionFilterGroup:solid})
        world.addBody(section)
      }
      const mid = new Vec3((a.x+b.x)/2,(a.y+b.y)/2+.65,(a.z+b.z)/2)
      const half = Math.hypot(a.x-b.x,a.z-b.z)/2
      const orientation = new Quaternion().setFromEuler(0, Math.atan2(a.x-b.x,a.z-b.z), 0)
      section.addShape(new Box(new Vec3(.24,1.3,half+.04)),mid.vsub(section.position),orientation)
    }
  }
  for (const {s,offset,radius} of track.obstacles) {
    const p = track.at(s,offset)
    world.addBody(new Body({position:new Vec3(p.x,p.y+.6,p.z),
      shape:new Cylinder(radius,radius,1.8,12), collisionFilterGroup:solid}))
  }
}

export function createDriver(track, t = tuning) {
  const base=t
  const field=track.devices?devices(track):null
  function setBody(id) {
    t=tune(base,id)
  }
  function steeringAt(speed) {
    return t.steering / (1 + t.steeringSpeedScale * Math.min(base.limit,speed)**2)
  }
  const rescue = createRescue(track)
  const world = new KartWorld({gravity:new Vec3(0,-t.gravity,0)})
  world.broadphase.useBoundingBoxes = true
  world.defaultContactMaterial.friction = t.wallFriction
  world.defaultContactMaterial.restitution = t.restitution
  scenery(world,track,t)
  const body = new Body({
    mass:t.mass, shape:new Box(new Vec3(1,.18,1.36)), collisionFilterGroup:solid,
    linearDamping:t.linearDamping, angularDamping:t.angularDamping
  })
  // Small roll cage prevents an inverted kart from falling through the road
  // during the overturn grace period. Cannon supports sphere/trimesh contacts.
  body.addShape(new Sphere(.28),new Vec3(0,.66,0))
  // A Box alone cannot contact a Trimesh in cannon-es 0.20. Round skid
  // corners keep the chassis above ground on side rolls or hard landings.
  for (const x of [-.8,.8]) for (const z of [-1.13,1.13]) {
    body.addShape(new Sphere(.19),new Vec3(x,0,z))
  }
  const car = new RaycastVehicle({ chassisBody: body, indexForwardAxis: 2, indexUpAxis: 1, indexRightAxis: 0 })
  for (const z of [-t.halfBase,t.halfBase]) {
    for (const x of [-t.halfAxle,t.halfAxle]) {
      car.addWheel({
        radius:t.radius, directionLocal:new Vec3(0,-1,0), axleLocal:new Vec3(1,0,0),
        chassisConnectionPointLocal:new Vec3(x,0,z), suspensionStiffness:t.spring,
        suspensionRestLength:t.rest, maxSuspensionTravel:t.travel,
        dampingRelaxation:t.rebound, dampingCompression:t.compression,
        frictionSlip:t.road.grip, rollInfluence:t.roll
      })
    }
  }
  car.addToWorld(world)
  const state = {}
  const right = new Vec3(), localRight = new Vec3(1,0,0)
  const forward = new Vec3(), localForward = new Vec3(0,0,-1)
  let steering, throttle
  body.addEventListener('collide', ({body: other,contact}) => {
    if (other.collisionFilterGroup !== solid) return
    const impulse = Math.abs(contact.getImpactVelocityAlongNormal())
    if (impulse >= t.impactThreshold) state.impact = Math.max(state.impact,impulse)
  })

  function reset(s = 0, offset = track.id==="forest" && s>110 && s<620?-3:0) {
    const p = track.at(s,offset)
    const rest = t.rest - t.gravity / (4*t.spring)
    body.position.set(p.x,p.y+t.radius+rest,p.z)
    body.quaternion.setFromEuler(Math.atan(p.slope),p.yaw,0,'YXZ')
    body.velocity.setZero()
    body.angularVelocity.setZero()
    body.force.setZero()
    body.torque.setZero()
    body.aabbNeedsUpdate = true
    body.updateInertiaWorld(true)
    steering = throttle = 0
    for (const w of car.wheelInfos) {
      w.steering = w.rotation = w.deltaRotation = w.engineForce = w.brake = 0
      w.suspensionLength = rest
      w.raycastResult.reset()
    }
    Object.assign(state,{
      forestRight:false,upper:false,airPath:"",flight:0,approach:false,settle:0,spent:false,pad:0,touch:-1,serial:state.serial??0,s:p.s, offset, surface:p.surface, grass:!p.onShortcut && Math.abs(offset)>p.halfWidth, speed:0, grounded:true,
      heldFor:0,turnSign:0,gas:false,jetWindow:0,kick:0,tow:0,wake:0,cool:0,grade:"",bias:0, drifting:false, slip:0, charge:0, boost:0, thrust:0, burn:0, impact:0, landing:0, rescue:''
    })
    rescue.clear(p.s)
    state.safeS = rescue.safeS
  }

  function recover(reason = '手动复位') {
    const spent=state.spent
    reset(rescue.safeS)
    state.spent=spent
    state.rescue = reason
  }

  function step({manualJet=false,drive=false,brake=false,reverse=false,steer=0,drift=false,turbo=false,superTurbo=false,slide=false,impaired=false} = {}) {
    state.rescue = ''
    if(field) {contact(track,field,state,body,t.dt,impaired||brake||reverse);if(state.pad>0) turbo=true}
    const speed = Math.abs(state.speed)
    const surface = state.grass ? t.grass : (t[state.surface] || t.road)
    const direction = Number(drive) - Number(reverse)
    const braking = brake || (drive && reverse) || state.speed * direction < -t.stop
    if (!impaired && state.surface==='launch' && drive && !braking && !reverse) turbo=true
    const yawAdjust = driftControl(state,steer,drift,braking||impaired,t,manualJet,drive)
    state.impact = state.landing = 0
    const thrust = impaired || braking || reverse || state.grass ? 0 :
      turbo ? (superTurbo ? 4 : state.burn>0 ? 3 : 2) : state.boost>0 || state.kick>0 || state.tow>0 ? 1 : 0
    state.thrust=thrust
    const boosting=thrust>0
    const boost=thrust>1?thrustSpec[thrust]:t.drift
    const target = braking ? 0 : boosting ? 1 : direction
    if (target * throttle <= 0) throttle = 0
    throttle += (target-throttle) * (1 - Math.exp(-t.throttleRate*t.dt))
    const limit = reverse ? t.reverseLimit : t.limit + (boosting ? boost.extraSpeed*(thrust===3?t.limit/base.limit:1) : 0)
    // Offset ordinary rolling losses near the upgraded engine's target. The
    // cap is still applied to actual velocity, including on a downward slope.
    const hold=t!==base && !reverse && !boosting ? speed*t.mass*t.linearDamping/(2*t.engine) : 0
    const output = throttle * (reverse ? t.reverseEngine : t.engine) * surface.power
      * Math.min(1, Math.max(0,(limit-speed)/t.throttleTaper+hold))
    const icy=surface===t.ice
    const maxAngle = steeringAt(speed)*(icy?(surface.control??.77):1)
    steering += (maxAngle * Math.max(-1, Math.min(1, steer)) - steering) * (1 - Math.exp(-t.steeringResponse*t.dt))
    const turn = steering * (state.drifting ? t.drift.turnFactor : 1)
    const grip = (t.traction??1)*(surface.grip + (surface.highSpeedGrip-surface.grip)*Math.min(1,speed/t.limit))
    const drag = braking ? t.brake*(icy?(surface.control??.56):1) : (target ? 0 : t.coast) + speed * surface.resistance
    for (let i=0; i<4; i++) {
      car.wheelInfos[i].frictionSlip = grip * (slide && i>=2 ? .43 : state.drifting && i>=2 ? t.drift.rearGrip : 1)
      // Countersteer the axles relative to the chassis to sustain a controlled
      // sideways velocity. All forces still come from tire contacts.
      car.setSteeringValue((i<2 ? turn+yawAdjust : 0) - state.bias,i)
      if (i>=2) car.applyEngineForce(output,i)
      car.setBrake(Math.min(drag,speed * t.mass / 8),i)
    }
    // Rear tyres supply the normal engine torque. Put the additional jet
    // thrust through the centre of mass so it cannot pitch the kart onto its
    // rear axle and disable steering exactly as it crests a hill.
    if(boosting && state.grounded) {
      body.vectorToWorldFrame(localForward,forward)
      body.force.addScaledVector(2*output*(boost.power-1),forward,body.force)
    }
    const vertical = body.velocity.y
    // Speed-dependent downforce keeps the tires loaded on hill crests and
    // keeps the fast jump short enough to land before the next bend.
    if(!state.airPath)body.force.y -= t.downforce * speed**2 * t.mass
    world.step(t.dt)

    // On slopes the wheels still apply a tiny downhill impulse before the
    // solver settles. Hold horizontal position only at a complete stop.
    if (!target && car.numWheelsOnGround === 4 && body.velocity.length() < t.stop) {
      body.position.x = body.previousPosition.x
      body.position.z = body.previousPosition.z
      body.velocity.setZero()
      body.angularVelocity.setZero()
    }
    const road = track.nearest(body.position.x,body.position.z)
    const grounded = car.numWheelsOnGround > 0
    if(track.id==='forest'){
      const h=deck(road.s)
      const above=h && road.offset>=-.8 && road.offset<=9.8 && body.position.y>=road.y+h
      if(state.upper&&!above)state.airPath='drop'
      state.upper=!!above
      if(above){road.y+=h;road.surface='road'}
      if(grounded && body.velocity.y<.5 && body.position.y-road.y<1.1)state.airPath=''
    }
    if (grounded && !state.grounded) {
      const roadSpeed = -body.velocity.x * Math.sin(road.yaw) - body.velocity.z * Math.cos(road.yaw)
      const closing = roadSpeed*road.slope - vertical
      if (closing > t.landingThreshold) state.landing = closing
    }
    // Don't stop the vertical arc when braking mid-jump. Only tires in contact
    // with the road deliver impulses, including when changing direction.
    body.vectorToWorldFrame(localForward,forward)
    const longitudinal = body.velocity.dot(forward)
    // Let the burst speed run down smoothly, even when releasing the throttle.
    const cap = boosting ? limit : Math.max(t.limit,state.speed - t.drift.speedDecay*t.dt)
    const capped = Math.max(-t.reverseLimit,Math.min(cap,longitudinal))
    if (grounded && capped !== longitudinal) body.velocity.addScaledVector(capped-longitudinal,forward,body.velocity)
    state.speed = body.velocity.dot(forward)
    if(track.jump?.stunt) stunt(state,road,body,grounded,t.dt,track.jump,impaired)
    state.s = road.s
    state.offset = road.offset
    state.grounded = grounded
    state.surface = road.surface
    state.grass = !road.onShortcut && Math.abs(road.offset)>road.halfWidth
    body.vectorToWorldFrame(localRight,right)
    measureSlip(state,body.velocity.dot(right),body.angularVelocity.y,t)
    const reason = rescue.observe(t.dt,road,body,grounded,target !== 0)
    state.safeS = rescue.safeS
    if (reason) recover(reason)
  }
  reset()
  return { field,body, car, state, step, reset, recover, setBody, steeringAt, get limit(){return t.limit}, get chargeRate(){return t.chargeRate??1} }
}
