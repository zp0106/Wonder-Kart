// Simulation only. Node runs the production rigid body and tyre solver at 60 Hz.
// No renderer, altered time step, network, browser, or race logic.
import assert from 'node:assert/strict'
import test from 'node:test'
import { createDriver, tuning } from './driving.mjs'
import { rescueLimits, createRescue } from './rescue.mjs'
import { track } from './track.mjs'

const gas = {drive:true}, brake = {brake:true}, reverse = {reverse:true}
const round = n => +n.toFixed(3)
const upY = q => 1-2*(q.x*q.x+q.z*q.z)
function run(driver, frames, command, check = () => {}) {
  for (let i=0; i<frames; i++) {
    driver.step(command)
    assert.equal(driver.state.rescue, '')
    check(driver.state)
  }
}

test('001–006 | progressive power, coasting, braking priority, deliberate reverse and drive', () => {
  const d = createDriver(track)
  const {state, body, car} = d
  // Include the final 40 m of the start straight for the higher race speed.
  d.reset(-40)
  const speeds = []
  let maxGain = 0, last = 0
  for (let i=1; i<=240; i++) {
    d.step(gas)
    maxGain = Math.max(maxGain, state.speed-last)
    assert.ok(state.speed >= last && state.speed <= tuning.limit)
    last = state.speed
    if (!(i%60)) speeds.push(round(last))
  }
  assert.ok(maxGain < .19 && last * 3.6 >= 110 && last * 3.6 <= 120)
  run(d,30,{})
  const coast = state.speed, start = state.s
  assert.ok(coast < last && coast > last*.85)
  let stopped = 0
  for (let i=1; i<=180; i++) {
    d.step({brake:true, drive:true})
    assert.ok(state.speed >= 0)
    if (!stopped && state.speed === 0) stopped = i
  }
  const distance = state.s-start
  assert.ok(stopped > 0 && stopped < 120 && distance > 21 && distance < 27)
  assert.equal(car.numWheelsOnGround, 4)
  assert.equal(body.velocity.length(), 0)
  const parkedS = state.s
  run(d,120,reverse, s=>assert.ok(s.speed <= 0 && s.speed >= -tuning.reverseLimit))
  const back = state.speed
  assert.ok(back < -4 && state.s < parkedS - 5)
  run(d,120,gas)
  assert.ok(state.speed > 8)
  console.log('speed m/s at 1–4s',speeds,'largest gain/step',round(maxGain),
    'coast 0.5s',round(coast),'stop m / s',round(distance),round(stopped*tuning.dt),'reverse m/s',round(back))
})

test('004,005,007,012 | speed-sensitive steering, grip and configurable speed cap', () => {
  const response = (frames, steer) => {
    const d = createDriver(track)
    run(d,frames,gas)
    run(d,15,{drive:true,steer})
    const {steering,frictionSlip} = d.car.wheelInfos[0]
    return {steering,frictionSlip,offset:d.state.offset}
  }
  const slow = response(35,1), fast = response(180,1), right = response(180,-1)
  assert.ok(slow.steering > fast.steering*2 && slow.frictionSlip > fast.frictionSlip)
  assert.ok(fast.offset < -.2 && right.offset > .2)
  assert.ok(Math.abs(fast.offset+right.offset)<.01)
  const capped = createDriver(track, {...tuning, limit:10})
  run(capped,240,gas,s=>assert.ok(s.speed <= 10))
  assert.ok(capped.state.speed > 9)
  console.log('steering radians slow/fast', round(slow.steering),round(fast.steering),
    'alternate cap 10 m/s observed',round(capped.state.speed))
})

test('007,013–014 | steer onto grass and back under throttle without rescue or impact', () => {
  const d = createDriver(track)
  let grass = 0, peak = 0, slowed = false, exit = false
  for (let i=0; i<240; i++) {
    const before = d.state.speed
    d.step({drive:true, steer:i<90 ? 0 : i<121 ? 1 : i<185 ? -1 : 1})
    const {state} = d
    assert.ok(!state.rescue && !state.impact)
    peak = Math.max(peak,Math.abs(state.offset))
    if (state.grass) {
      grass++
      if (state.speed < before && d.car.wheelInfos[0].frictionSlip <= tuning.grass.grip) slowed = true
    } else if (grass) exit = true
  }
  assert.ok(slowed && exit && grass>15 && peak>track.halfWidth)
  assert.ok(Math.abs(d.state.offset)<1 && !d.state.grass && d.state.speed > 14)
  console.log('grass frames',grass,'peak offset / returned offset m',round(peak),round(d.state.offset))
})

function impactAt(driver, wall) {
  if (wall) {
    driver.reset(18)
    driver.body.quaternion.setFromEuler(0,-Math.PI/2,0)
  }
  for (let i=0; i<400; i++) {
    driver.step(gas)
    const {state} = driver
    assert.ok(!state.rescue && Math.abs(state.offset)<track.rail)
    if (state.impact) return state.impact
  }
  assert.fail('no collision')
}

test('003,009,015 | impact against rail and obstacle, reverse away and drive again', () => {
  for (const wall of [false,true]) {
    const d = createDriver(track)
    const force = impactAt(d,wall)
    const at = Math.abs(d.state.offset)
    assert.ok(force>5 && d.state.grass)
    if (wall) assert.ok(at > 9.5)
    else {
      const obstacle = track.obstacles[0]
      assert.ok(Math.abs(d.state.s-obstacle.s) < 2 && at < 9)
    }
    run(d,130,reverse)
    const back = d.state.offset
    assert.ok(!d.state.grass && Math.abs(back)<5 && d.state.speed < -3)
    run(d,80,gas)
    assert.ok(d.state.speed>4)
    console.log(wall?'rail':'obstacle','impact m/s',round(force),'offset m hit/after reverse',round(at),round(back))
  }
})

test('008,010–011 | slope parking, ramp at different speeds and braking while airborne', () => {
  const d = createDriver(track)
  for (const s of [150,255,336,343]) {
    d.reset(s)
    run(d,120,brake)
    assert.ok(Math.abs(d.state.s-s)<.001 && d.body.velocity.length()===0)
  }
  for (const [start,braking] of [[300,false],[300,true],[325,true]]) {
    d.reset(start)
    let flight=0, clearance=0, first=0, landing=0, settled=false
    for (let i=0; i<360 && d.state.s<370; i++) {
      const previous = d.state.speed
      d.step(braking && !d.state.grounded ? {brake:true,steer:-1} : gas)
      const {state,body,car} = d
      const above = body.position.y-track.at(state.s).y
      assert.ok(!state.rescue && above>.35 && above<2.2 && upY(body.quaternion)>.94)
      if (!state.grounded) {
        if (!flight++) first = state.s
        clearance = Math.max(clearance,above)
        assert.ok(Math.abs(state.speed-previous)<.3)
      }
      if (state.landing) {
        assert.equal(landing,0)
        landing = state.s
      }
      if (landing && state.s>landing+7 && car.numWheelsOnGround===4) settled = true
    }
    assert.ok(flight>=25 && flight<65 && settled && landing>track.jump.lip && d.state.s>=370)
    console.log('jump from',start,'air brake',braking,'takeoff/landing s(m)',round(first),round(landing),
      'air seconds',round(flight*tuning.dt),'peak chassis centre over ground m',round(clearance))
  }
})

test('016–020 | fallen, outside and overturned recover to a safe, aligned pose. No reset loop', () => {
  const d = createDriver(track)
  for (const roll of [0,Math.PI/2,-Math.PI/2,Math.PI,null]) {
    d.reset(18)
    if (roll===null) d.body.position.x = track.rail + rescueLimits.outsideFence+2
    else if (!roll) d.body.position.y = -5
    else {
      d.body.position.y = 1
      d.body.quaternion.setFromEuler(0,0,roll)
    }
    let frames = 0
    do { d.step(); frames++ } while (!d.state.rescue && frames<100)
    assert.equal(d.state.rescue, roll ? '翻车救援' : '跌落救援')
    assert.ok(roll ? frames===Math.ceil(rescueLimits.overturnedSeconds/tuning.dt) : frames===1)
    assert.equal(d.state.s,15)
    assert.equal(d.state.offset,0)
    assert.ok(upY(d.body.quaternion)>.99 && d.body.velocity.length()===0)
    run(d,60,gas)
    assert.ok(d.state.s>18 && d.state.speed>6)
  }
  d.reset(18)
  d.body.position.y=1
  d.body.quaternion.setFromEuler(0,0,.8)
  run(d,120,{})
  assert.ok(upY(d.body.quaternion)>.99)
})

test('018 | no rescue while parked or after a short collision, rescue under sustained effort', () => {
  const d = createDriver(track)
  run(d,360,{})
  impactAt(d,true)
  run(d,45,gas)
  run(d,240,brake)
  assert.ok(d.state.grass)
  let frames=0
  do { d.step(gas); frames++ } while (!d.state.rescue && frames<300)
  assert.equal(d.state.rescue,'脱困救援')
  assert.ok(frames*tuning.dt >= rescueLimits.effortSeconds && d.state.s === 15)
  run(d,60,gas)
  assert.ok(!d.state.grass && d.state.speed>6)
  console.log('blocked effort to recovery, seconds',round(frames*tuning.dt))
})

test('019–020 | manual recovery follows recent safe progress, valid across all anchors', () => {
  const d = createDriver(track)
  run(d,220,gas)
  const s = d.state.s
  d.recover()
  assert.equal(d.state.rescue,'手动复位')
  assert.ok(d.state.s<=s && d.state.s>s-track.resetSpacing)
  assert.equal(d.state.speed,0)
  for (const anchor of track.safePoints) {
    d.reset(anchor)
    run(d,5,{})
    d.recover()
    assert.equal(d.state.safeS,anchor)
    assert.equal(d.state.s,anchor)
    const p = track.at(anchor)
    assert.ok(Math.abs(Math.sin(p.yaw/2)-d.body.quaternion.y)<.01)
    run(d,5,{})
    assert.ok(d.state.grounded && !d.state.grass)
  }
  const mock = { ...track, obstacles:[{s:15,offset:0,radius:1}] }
  const filtered = createRescue(mock)
  filtered.clear(18)
  assert.equal(filtered.safeS,0)
})

// Test-only digital input fixture. Every 100 ms, aim at a point 14 m ahead
// with one of three steering states. Never edit the car or teleport it.
function testSteer({state,body}) {
  const p = track.at(state.s+14)
  const dx = p.x-body.position.x, dz = p.z-body.position.z
  const q = body.quaternion
  const yaw = Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.y*q.y+q.x*q.x))
  const bearing = Math.atan2(-dx,-dz)-yaw
  const need = 4*tuning.halfBase*Math.sin(bearing)/Math.hypot(dx,dz)
  const available = tuning.steering/(1+tuning.steeringSpeedScale*state.speed**2)
  return Math.abs(need)>.4*available ? Math.sign(need) : 0
}

test('continuous loops | three laps, hills, S-bend, jump and no false rescue at seam', () => {
  const d = createDriver(track)
  let passes=0, previous=0, steer=0, peak=0, flight=0, landings=0, highest=0
  const start = performance.now()
  for (let i=0; i<8100 && passes<3; i++) {
    if (!(i%6)) steer=testSteer(d)
    const s = d.state.s
    d.step({drive:true,steer})
    const {state,body} = d
    const ds = (state.s-s+track.length)%track.length
    assert.ok(ds<.65 && !state.grass && !state.rescue && !state.impact)
    assert.ok(upY(body.quaternion)>.94 && body.position.y-track.at(state.s).y>.3)
    peak=Math.max(peak,Math.abs(state.offset))
    highest=Math.max(highest,body.position.y)
    if (!state.grounded) {
      assert.ok(state.s>track.jump.start && state.s<track.jump.end+10)
      flight++
    }
    if (state.landing) landings++
    if (s-state.s>track.length/2) {
      const seconds = (i+1-previous)*tuning.dt
      assert.ok(seconds>=19 && seconds<=25 && peak<2 && highest>6)
      assert.ok(flight>35 && landings===1)
      console.log('loop',++passes,'simulation seconds',seconds,'max offset m',round(peak),
        'air seconds',round(flight*tuning.dt),'landings',landings)
      previous = i+1
      peak=highest=flight=landings=0
    }
  }
  assert.equal(passes,3)
  console.log('simulation steps',previous,'Node elapsed ms',round(performance.now()-start))
})


test('V0.0.3 | two linked turn exits count measured slip and propel the kart beyond road speed', () => {
  const d=createDriver(track)
  const {state}=d
  run(d,220,gas)
  const start=state.speed, bursts=[]
  const steer=-.58
  for(const duration of [42,39]) {
    run(d,duration,{drive:true,steer,drift:true})
    assert.ok(state.drifting && state.slip<-.1 && state.charge>=tuning.drift.ready)
    const charge=state.charge, slip=state.slip
    run(d,1,{drive:true,steer})
    assert.ok(!state.drifting && state.charge===0 && state.boost>.5)
    bursts.push({charge:round(charge),slip:round(slip),seconds:round(state.boost)})
    run(d,8,{drive:true,steer})
    assert.ok(state.boost>0 && !state.grass && Math.abs(state.offset)<1)
  }
  assert.ok(state.speed>tuning.limit+2 && state.speed<=tuning.limit+tuning.drift.extraSpeed)
  console.log('linked exits',bursts,'km/h before and after',round(start*3.6),round(state.speed*3.6))
  d.step(brake)
  assert.equal(state.boost,0)
})

test('V0.0.3 | no energy for straight driving, tapping drift, low speed, or after recovery', () => {
  const d=createDriver(track)
  const {state}=d
  d.reset(-5,2.25)
  assert.equal(state.offset,2.25)
  assert.ok(Math.abs(d.body.position.x-2.25)<1e-6)
  run(d,50,{drive:true,steer:1,drift:true},s=>assert.ok(!s.drifting && !s.charge && !s.boost))
  d.reset()
  run(d,200,{drive:true,drift:true},s=>assert.ok(!s.drifting && !s.charge && !s.boost))
  run(d,7,{drive:true,steer:-1,drift:true})
  run(d,10,gas)
  assert.ok(!state.charge && !state.boost)
  run(d,42,{drive:true,steer:-.6,drift:true})
  assert.ok(state.charge>tuning.drift.ready)
  d.recover()
  run(d,1,gas)
  assert.ok(!state.charge && !state.drifting && !state.boost && !state.slip)
})
