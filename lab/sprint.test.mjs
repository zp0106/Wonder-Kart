import test from 'node:test'
import assert from 'node:assert/strict'
import {createDriver} from './driving.mjs'
import {createRace} from './race.mjs'
import {track,falls} from './track.mjs'
import {motors} from './motors.mjs'
import {collection,saveKey} from './collection.mjs'
import {validate} from './backup.mjs'
import {snapshot,receiveFrame} from './sync.mjs'
import {rollItem} from './items.mjs'
test('actual boxes use pickup order for human and AI, independent of teams and later overtakes',()=>{
 for(const kind of ['solo','team'])for(const id of [0,1])for(const rank of [0,1,3]){
  const race=createRace(track,createDriver(track),{kind,opponents:3,random:()=>.99})
  race.phase='racing'
  const row=race.rows[id]
  assert.equal(!!row.pilot,!!id)
  race.order.splice(race.order.indexOf(row),1)
  race.order.splice(rank,0,row)
  const b=race.items.boxes[0]
  row.driver.reset(b.s,b.offset)
  race.items.step(1/60)
  const item=rollItem(rank/3,kind==='team',()=>.99)
  assert.equal(row.slots[0],item)
  race.order.reverse()
  race.items.step(1/60)
  assert.equal(row.slots[0],item)
 }
})
test('plate ownership, clear, backup and independent AI performance',async()=>{
 const data=new Map([[saveKey,JSON.stringify({coins:1100,paid:['old'],owned:[],look:{body:0}})]])
 const store={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}
 const w=collection(store)
 await w.select('plate',3,true)
 assert.equal(w.state.coins,200)
 assert.equal(w.state.look.plate??0,0)
 await w.select('plate',3)
 validate(JSON.parse(data.get(saveKey)))
 assert.equal(collection(store).state.look.plate,3)
 await w.select('plate',0)
 assert.equal(collection(store).state.look.plate,0)
 const seen=new Set()
 for(let aiSeed=1;aiSeed<100&&seen.size<17;aiSeed+=7){
  const race=createRace(track,createDriver(track),{aiSeed})
  for(const d of race.opponents){
   seen.add(d.look.body)
   assert.equal(d.limit,motors[d.look.body].speed/3.6)
  }
 }
 assert.equal(seen.size,17)
 assert.deepEqual(collection(store).state.owned,['plate:3'])
})
test('icefall official green timing and wake timer travel to replica',()=>{
 const opts={aiSeed:917,humans:[{mode:'expert'},{mode:'expert'}],opponents:1}
 const h=createRace(falls,createDriver(falls),opts),g=createRace(falls,createDriver(falls),{...opts,self:1})
 for(let i=180;i>0;i--)h.tick({drive:i<10})
 assert.equal(h.me.driver.state.grade,'go')
 assert.equal(h.rows[1].driver.state.grade,'late')
 for(const r of h.rows){
  r.driver.reset(55+10*r.id);r.driver.body.velocity.z=-26;r.controls={drive:true}
 }
 for(let i=0;i<40;i++)h.tick({drive:true})
 assert.ok(h.me.driver.state.tow>0)
 assert.ok(receiveFrame(g,JSON.parse(JSON.stringify(snapshot(h))),1))
 assert.ok(g.rows[0].driver.state.tow>0)
 h.recover()
 assert.equal(h.me.driver.state.tow,0)
})
