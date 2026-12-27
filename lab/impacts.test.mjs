import test from 'node:test'
import assert from 'node:assert/strict'
import {createRace,progress} from './race.mjs'
import {createDriver,tuning} from './driving.mjs'
import {track} from './track.mjs'
import {itemRules} from './items.mjs'

const {dt}=tuning
// Isolate one attack on the start straight. Remove pickups so an AI cannot
// draw a shield during the flight. Shot, collision and physics run on race.tick.
const straight={...track,boxRows:[]}
function exercise(type,ai) {
  const humans=[{mode:'expert'}]
  if(!ai) humans.push({mode:'expert'})
  let before,impactSpeed
  const race=createRace(straight,createDriver(straight),{
    kind:'solo',opponents:1,humans,
    onEvent(id,event,item,source) {
      if(id===1 && event==='hit') {
        assert.equal(item,type)
        assert.equal(source,0)
        impactSpeed=target.driver.body.velocity.length()
      }
    }
  })
  const [attacker,target]=race.rows
  const {driver}=target
  const {state,body}=driver
  while(race.phase==='countdown') race.tick()
  for(const [row,s] of [[attacker,type==='banana'?-11:-41],[target,-30]]) {
    // Keep the launcher out of the victim's lane after impact.
    row.driver.reset(s,row===attacker && type!=='banana' ? -4 : 0)
    row.lastS=row.driver.state.s
    row.score=progress(straight,row.lastS)
    row.driver.state.speed=20
    row.driver.body.velocity.z=-20
  }
  // Feed identical commands via the pilot and human control paths.
  assert.equal(!!target.pilot,ai)
  if(ai) target.pilot=()=>target.controls
  attacker.slots[0]=type
  assert.ok(race.items.use())
  while(!target.hit && race.elapsed<2.1) {
    before=body.velocity.length()
    race.tick()
  }
  const spec=itemRules[type]
  assert.equal(target.hitType,type)
  assert.ok(before>12 && impactSpeed<before*.85)
  assert.ok(Math.abs(impactSpeed/before-spec.retain)<.01)
  assert.equal(target.hitDuration,spec.hit)
  const contact=race.elapsed
  let slide=0,topSpeed=0
  const steer={drive:true,steer:.4,drift:true,turbo:true}
  target.controls=steer
  while(target.hit && race.elapsed<6) {
    const filtered=race.items.apply(target,steer)
    assert.equal(filtered.drift,false)
    assert.ok(!filtered.turbo)
    if(type==='ice') assert.ok(filtered.brake && filtered.steer>0 && filtered.steer<.05)
    if(type==='water') assert.ok(filtered.brake && filtered.steer===0)
    if(type==='tornado') assert.ok(filtered.slide && filtered.steer===0)
    if(type==='rocket') assert.ok(!filtered.drive && filtered.steer<=.2)
    slide=Math.max(slide,Math.abs(state.offset))
    topSpeed=Math.max(topSpeed,state.speed)
    assert.ok(!state.rescue && !state.drifting && !state.thrust)
    race.tick()
    target.controls={drive:true}
  }
  const seconds=race.elapsed-contact
  assert.ok(seconds>=1 && seconds<=3 && Math.abs(seconds-spec.hit)<dt*1.1)
  assert.equal(target.hitType,'')
  assert.equal(race.items.apply(target,steer),steer)
  const bottom=state.speed
  if(type==='banana') assert.ok(slide>.3)
  if(type==='ice' || type==='water') assert.ok(bottom<.6)
  if(type==='cloud') assert.ok(topSpeed<18)
  for(let i=0;i<50;i++) race.tick()
  assert.ok(state.speed>bottom+3 && !state.rescue)
  return [seconds,impactSpeed,bottom,state.speed,slide].map(n=>Number(n.toFixed(3)))
}

for(const type of ['rocket','water','banana','tornado','cloud','ice']) {
  test(type+' | actual impact and recovery match for pilot and human seats',()=>{
    const sample=exercise(type,false)
    assert.deepEqual(exercise(type,true),sample)
    console.log(type,'seconds, impact/end/after m/s, peak offset m',sample)
  })
}
