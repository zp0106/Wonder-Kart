import test from 'node:test'
import assert from 'node:assert/strict'
import { bay } from './track.mjs'
import { createDriver } from './driving.mjs'
import { createRace } from './race.mjs'
import { assisted } from './pilot.mjs'

test('Rainbow Bay | closed graded bridge, opposing turns and a shorter legal pier',()=>{
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
  const n=Math.ceil(bay.length*5)
  let road=0, shortcut=0, previous=bay.at(0), pier=previous
  for(let i=1;i<=n;i++){
    const s=i*bay.length/n, p=bay.at(s), q=bay.at(s,p.pier??0)
    road+=distance(previous,p)
    shortcut+=distance(pier,q)
    const sample=bay.nearest(q.x,q.z)
    assert.ok(Math.abs(sample.offset-q.offset)<1e-6)
    assert.ok(distance(sample,q)<1e-6)
    assert.ok(sample.onShortcut || Math.abs(q.offset)<q.halfWidth)
    previous=p
    pier=q
  }
  assert.ok(bay.at(69).y>3 && bay.at(104).y<.01)
  assert.ok(bay.legs.some((l,i)=>i && bay.legs[i-1].k*l.k<0))
  assert.ok(road-shortcut>10)
  console.log('3D main, pier line, savings (m)',road,shortcut,road-shortcut)
})

test('Rainbow Bay | driving the pier via regular controls counts three laps without clipping the island',()=>{
  const driver=createDriver(bay)
  const race=createRace(bay,driver,{kind:'pure',opponents:0,mode:'expert'})
  // Aim the existing steering assist at the optional ribbon. The race itself uses
  // the ordinary physics, track and timing gates, including one through the fork.
  const aim={at(s) {return bay.at(s,bay.at(s).pier??0)}}
  let onPier=0, last=false
  for(let i=0;i<60*95 && !driver.finished;i++){
    const approach=driver.state.s>40 && driver.state.s<218
    const input=assisted(approach?aim:bay,driver,{},'child')
    if(approach) input.drift=false
    race.tick(input)
    const {s,offset,rescue,impact,grass}=driver.state
    const inside=s>136 && s<170
    if(inside) {
      assert.ok(offset>8 && !grass,'left the pier')
      if(!last) onPier++
    }
    last=inside
    assert.ok(!impact && !rescue)
  }
  assert.equal(onPier,3)
  assert.equal(race.me.score.completed,3)
  console.log('pier traversals',onPier,'three laps (s)',race.me.score.time)
})

test('Rainbow Bay | team items and independent AI finish on the main course',()=>{
  const driver=createDriver(bay)
  const race=createRace(bay,driver,{kind:'team',opponents:1,mode:'child',random:()=>.9})
  let picked=false
  for(let i=0;i<60*135 && race.phase!=='done';i++) {
    race.tick()
    if(race.me.slots.some(Boolean)) picked=true
  }
  assert.ok(picked)
  assert.ok(race.rows.every(r=>r.score.completed===3))
  assert.equal(race.phase,'done')
  assert.equal(race.winner,race.order[0])
  console.log('team race finish times (s)',race.rows.map(r=>r.score.time))
})
