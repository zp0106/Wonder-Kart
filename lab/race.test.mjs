import assert from 'node:assert/strict'
import test from 'node:test'
import { createDriver, tuning } from './driving.mjs'
import { createRace, progress } from './race.mjs'
import { assisted } from './pilot.mjs'
import { track } from './track.mjs'

test('start stripe, ordered gates, reversing, repeated crossings and recovery',()=>{
  const route={length:100,arch:17,checkpoints:[.25,.5,.75]}
  const p=progress(route,16)
  let time=0
  const move=(s,recovery=false)=>p.update((100+s)%100,time+=tuning.dt,recovery)
  move(17); move(16); move(17)
  assert.equal(p.completed,0)
  for(let i=18;i<=117;i++) move(i)
  assert.equal(p.completed,1)
  move(116);move(117)
  move(115,true)
  for(let i=116;i<=217;i++) move(i)
  assert.equal(p.completed,2)
  for(let i=218;i<=316;i++) move(i)
  move(318)
  assert.equal(p.completed,3)
  assert.ok(Math.abs(p.time-(time-tuning.dt/2))<1e-6)
  const end=p.time
  move(319)
  assert.equal(p.time,end)
  const missed=progress(route,16)
  missed.update(17,1)
  missed.update(45,2,true)
  for(let i=46;i<=117;i++) missed.update(i%100,i)
  assert.equal(missed.completed,0)
  const alternate=progress({...route,racePosition:s=>s/2},32)
  for(let i=33;i<=234;i++) alternate.update(i%200,i)
  assert.equal(alternate.completed,1)
})

test('assistance changes command inputs, never chassis settings; manual brake and reverse prevail',()=>{
  const d=createDriver(track)
  const manual={drive:false,steer:0}
  assert.equal(assisted(track,d,manual,'expert'),manual)
  assert.equal(assisted(track,d,manual,'child').drive,true)
  assert.equal(assisted(track,d,{brake:true},'child').drive,false)
  assert.equal(assisted(track,d,{reverse:true},'child').reverse,true)
  d.reset(96)
  const child=assisted(track,d,manual,'child'),casual=assisted(track,d,manual,'casual')
  assert.ok(child.steer<casual.steer && casual.steer<0 && !casual.drive)
  assert.equal(d.body.mass,tuning.mass)
})

test('solo countdown locks controls; manual reset cannot advance or duplicate progress',()=>{
  const player=createDriver(track)
  const race=createRace(track,player,{opponents:0,mode:'expert'})
  const score=race.rows[0].score
  assert.equal(race.rank,1)
  assert.equal(race.opponents.length,0)
  const initial=player.state.s
  for(let i=0;i<180;i++) race.tick({drive:true})
  assert.equal(race.elapsed,0)
  assert.equal(player.state.s,initial)
  for(let i=0;i<120;i++) race.tick({drive:true})
  const before=score.distance
  assert.ok(before>0)
  race.recover()
  assert.ok(score.distance<=before)
  const first=score.distance
  race.recover()
  assert.equal(score.distance,first)
  assert.equal(score.completed,0)
  // Exercise a stale safe position ahead of a kart backing along the verge.
  player.reset(17)
  race.recover()
  assert.ok(score.distance<=first)
})

test('eight karts, AI overtaking, valid three-lap finish and frozen classification',()=>{
  const player=createDriver(track)
  const race=createRace(track,player,{opponents:7,mode:'child',difficulty:'mixed'})
  assert.equal(new Set(race.drivers.map(d=>d.body)).size,8)
  assert.equal(new Set(race.drivers.map(d=>d.state.s)).size,8)
  assert.equal(race.rank,8)
  const prev=race.rows.map(row=>row.score.distance)
  let passes=0, gain=0,loss=0,drifts=0,boosts=0,contacts=0,brakes=0,rescues=0
  for(let i=0;i<60*110 && race.phase!=='done';i++) {
    // Hold the player on the grid for a few seconds, the AI field runs independently.
    race.tick({brake:i<180+60*4})
    if(i===360) {
      assert.ok(player.state.speed<.1)
      assert.ok(race.opponents.every(d=>d.state.speed>5))
    }
    for(const {id,score,driver,intent} of race.rows) {
      if(!driver.finished && id) {
        if(intent?.brake) brakes++
        if(driver.state.rescue) rescues++
        if(driver.state.impact) contacts++
      }
      if(!id){if(driver.state.drifting) drifts++; if(driver.state.boost>0) boosts++}
      for(let j=0;j<id;j++) {
        const other=race.rows[j]
        if(driver.state.rescue || other.driver.state.rescue || driver.finished || other.driver.finished) continue
        const diff=score.distance-other.score.distance
        if((prev[id]-prev[j])*diff<0){
          if(j) passes++
          else if(diff<0) gain++
          else loss++
        }
      }
    }
    for(const row of race.rows) prev[row.id]=row.score.distance
  }
  const times=race.order.filter(row=>row.driver.finished).map(row=>row.score.time)
  console.log('8 karts; player finish (s), rank, completed laps, AI order swaps, player gains/losses, AI braking/contact/rescue steps, drift/boost steps',
    race.rows[0].score.time,race.rank,race.rows[0].score.completed,passes,gain,loss,brakes,contacts,rescues,drifts,boosts)
  console.log('finished times in order (s)',times)
  assert.equal(race.phase,'done')
  assert.equal(race.rows[0].score.completed,3)
  assert.ok(passes && gain && brakes && drifts && boosts)
  assert.ok(times.length>1 && times.every((t,i)=>t>0 && (!i || times[i-1]<=t)))
  assert.equal(race.rank,times.length)
  assert.equal(race.order[race.rank-1].id,0)
  const elapsed=race.elapsed
  race.recover()
  race.tick({drive:true})
  assert.equal(race.elapsed,elapsed)
})

test('side-by-side passes: take the lead, brake, lose it and pass again',()=>{
  const race=createRace(track,createDriver(track),{opponents:1,difficulty:0,mode:'child'})
  const changes=[]
  for(let i=0;i<60*12 && changes.length<3;i++){
    const rank=race.rank
    race.tick({brake:changes.length===1})
    assert.ok(race.drivers.every(d=>!d.state.rescue))
    if(rank!==race.rank) {
      const [player,ai]=race.drivers
      const gap=Math.abs(player.state.offset-ai.state.offset)
      assert.ok(gap>2)
      changes.push([race.rank,Number(race.elapsed.toFixed(3)),Number(gap.toFixed(2))])
    }
  }
  console.log('player rank, seconds, lateral gap (m)',changes)
  assert.deepEqual(changes.map(r=>r[0]),[1,2,1])
})
