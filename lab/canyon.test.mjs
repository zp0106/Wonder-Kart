import test from 'node:test'
import assert from 'node:assert/strict'
import {canyon as t} from './track.mjs'
import {createDriver} from './driving.mjs'
import {createRace} from './race.mjs'
import {snapshot,receiveFrame} from './sync.mjs'

test('峡谷两条线路与儿童三圈',()=>{
  let meters=0,last=t.at(0)
  for(let s=.25;s<t.length;s+=.25){
    const p=t.at(s,t.at(s).pier??0)
    assert.ok(Math.abs(t.nearest(p.x,p.z).s-s)<.001)
    meters+=Math.hypot(p.x-last.x,p.y-last.y,p.z-last.z)
    last=p
  }
  assert.ok(meters<t.length-20)
  const d=createDriver(t),k=d.state
  const opts={opponents:2,difficulty:3,humans:[{mode:'child'}]}
  const race=createRace(t,d,opts),guest=createRace(t,createDriver(t),opts)
  let rescues=0,peak=0
  const cuts=new Set(),main=new Set(),pads=new Set()
  for(let i=0;i<60*135 && race.phase!=='done';i++){
    race.tick({steer:race.me.score.completed===1&&k.s>98&&k.s<107?-1:0})
    for(const {id,driver:{state:a}} of race.rows){
      if(a.s>220&&a.s<250)(a.offset>8?cuts:main).add(id)
      if(a.pad>0)pads.add(id)
      if(a.rescue){console.log(id,a.s,a.rescue);rescues++}
    }
    peak=Math.max(peak,k.speed)
    if(i%60===0){
      assert.ok(receiveFrame(guest,JSON.parse(JSON.stringify(snapshot(race))),i))
      assert.deepEqual(guest.field.broken,race.field.broken)
    }
  }
  console.log({meters,peak,rescues,cuts,main,pads,times:race.rows.map(r=>r.score.time)})
  assert.ok(!rescues&&cuts.has(0)&&cuts.size>=2&&main.size>=2&&pads.size===3&&race.rows.every(r=>r.score.completed===3))
})
