import test from 'node:test'
import assert from 'node:assert/strict'
import {forest as track} from './track.mjs'
import {createRace} from './race.mjs'
import {createDriver} from './driving.mjs'
import {snapshot,receiveFrame} from './sync.mjs'
import {collection,saveKey} from './collection.mjs'
import {validate,capture} from './backup.mjs'

test('断口低速坠落回到左侧，弹射未达速度从桥下继续',()=>{
 const d=createDriver(track),k=d.state
 d.reset(144,4)
 d.body.velocity.z=-8
 for(let i=0;i<130&&!k.rescue;i++)d.step({drive:true})
 assert.equal(k.rescue,'跌落救援')
 assert.ok(k.s<146&&k.offset<0&&!k.upper&&!k.airPath)
 d.reset(417,4)
 d.body.velocity.x=13
 for(let i=0;i<515&&k.s<566;i++){
  d.step({drive:true})
  assert.ok(!k.upper&&!k.airPath&&!k.rescue)
 }
 assert.ok(k.s>=566)
})
test('弹射从真实速度起跳，跨层香蕉皮隔离，远端同步，复位返回安全线',()=>{
 const opt={opponents:1,kind:'team',humans:[{mode:'expert'},{mode:'expert'}]}
 const r=createRace(track,createDriver(track),opt),replica=createRace(track,createDriver(track),{...opt,self:1})
 const [a,b]=r.drivers
 a.reset(413,4);a.body.velocity.x=33
 for(let i=0;i<215&&a.state.s<500;i++)a.step({drive:true,turbo:true})
 assert.ok(a.state.upper&&a.state.grounded)
 r.phase='racing'
 r.me.slots[0]='banana'
 assert.ok(r.items.use())
 const trap=r.items.objects[0]
 b.reset(trap.s,trap.offset)
 assert.ok(a.body.position.y-b.body.position.y>4.6)
 assert.ok(receiveFrame(replica,JSON.parse(JSON.stringify(snapshot(r))),0))
 assert.ok(replica.items.objects[0].upper&&replica.drivers[0].state.upper&&!replica.drivers[1].state.upper)
 for(let i=0;i<60;i++)r.items.step(1/60)
 assert.equal(r.rows[1].hit,0)
 b.state.upper=true
 r.items.step(1/60)
 assert.ok(r.rows[1].hit>0)
 a.recover()
 assert.ok(a.state.offset<0&&!a.state.upper&&a.state.s<=500)
})
test('V1.1 四款旧车牌逐一保留，新车牌只扣一次，备份往返',async()=>{
 for(let plate=0;plate<4;plate++){
  const saved={coins:1100,paid:['first'],owned:['plate:1','plate:2','plate:3'],look:{plate,body:0,character:0,skin:0,outfit:0,color:0}}
  const map=new Map([[saveKey,JSON.stringify(saved)]])
  const store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}
  const w=collection(store)
  assert.deepEqual(w.state,saved)
  for(let i=0;i<2;i++)await w.select('plate',6,true)
  assert.equal(w.state.coins,100)
  assert.equal(w.state.look.plate,plate)
  await w.select('plate',6)
  assert.deepEqual(validate(JSON.parse(JSON.stringify(capture(store)))).wallet,w.state)
 }
})
