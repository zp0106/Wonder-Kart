import test from 'node:test'
import assert from 'node:assert/strict'
import {oasis as t} from './track.mjs'
import {createDriver} from './driving.mjs'
import {createRace} from './race.mjs'
import {prize} from './collection.mjs'
import {snapshot,receiveFrame} from './sync.mjs'

test('三圈、主路、近道与特技快照',()=>{
  let length=0,last=t.at(0)
  for(let s=.25;s<t.length;s+=.25){
    const p=t.at(s,t.at(s).pier??0)
    assert.ok(Math.abs(t.nearest(p.x,p.z).s-s)<.001)
    length+=Math.hypot(p.x-last.x,p.y-last.y,p.z-last.z)
    last=p
  }
  assert.ok(length<t.length-18)
  const opts={opponents:2,difficulty:3,humans:[{mode:'child'}]}
  const h=createRace(t,createDriver(t),opts),g=createRace(t,createDriver(t),{...opts,self:1})
  const main=new Set(),cut=new Set(),pads=new Set(),surfaces=new Set(),tricks=[0,0,0],seq=[0,0,0]
  let resets=0,flights=0,passes=0
  let order=h.order.map(r=>r.id).join()
  const lines=[new Set(),new Set(),new Set()]
  for(let i=0;i<60*175&&h.phase!=='done';i++){
    const k=h.me.driver.state
    h.tick({steer:h.me.score.completed===1&&k.s>359&&k.s<369?-1:0})
    const next=h.order.map(r=>r.id).join()
    if(next!==order&&h.elapsed>5)passes++
    order=next
    for(const {driver:{state:a},id} of h.rows){
      if(a.s>480&&a.s<515) lines[id].add(a.offset>8?'cut':'main')
      if(a.s>480&&a.s<515)(a.offset>8?cut:main).add(id)
      if(a.rescue){resets++;console.log(id,a.s,a.rescue)}
      if(a.cue==='pad')pads.add(id)
      if(a.serial!==seq[id]&&a.cue==='trick')tricks[id]++
      seq[id]=a.serial
      surfaces.add(a.surface)
    }
    if(i%12===0){
      assert.ok(receiveFrame(g,JSON.parse(JSON.stringify(snapshot(h))),i))
      for(const {driver:{state:a},score,id} of h.rows){
        const b=g.rows[id]
        if(a.flight)flights++
        assert.equal(a.flight,b.driver.state.flight)
        assert.equal(a.pad,b.driver.state.pad)
        assert.equal(a.cue,b.driver.state.cue)
        assert.equal(score.completed,b.score.completed)
      }
    }
  }
  assert.ok(receiveFrame(g,JSON.parse(JSON.stringify(snapshot(h))),20000))
  assert.equal(h.winner.id,g.winner.id)
  assert.equal(g.phase,'done')
  assert.deepEqual(g.order.map(r=>r.id),h.order.map(r=>r.id))
  const awards=h.rows.map((me,i)=>{
    const amount=prize({...h,me},opts)
    assert.ok(amount>0)
    assert.equal(amount,prize({...g,me:g.rows[i]},opts))
    return amount
  })
  console.log({mainLength:t.length,passes,lines,awards,length,main,cut,pads,tricks,surfaces,resets,flights,times:h.rows.map(r=>r.score.time)})
  assert.equal(resets,0)
  assert.ok(h.rows.every(r=>r.score.completed===3))
  assert.ok(main.size>=2&&cut.has(0)&&cut.size>=2&&pads.size===3)
  assert.ok(flights>0&&tricks.every(n=>n===3)&&surfaces.has('quicksand')&&surfaces.has('puddle'))
})
