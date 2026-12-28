import {courses} from '../courses.mjs'
import {createRace} from '../race.mjs'
import {createDriver} from '../driving.mjs'
import {snapshot,receiveFrame} from '../sync.mjs'
import assert from 'node:assert/strict'
const [name,count='7',skill='mixed',kind='pure']=process.argv.slice(2)
const t=courses[name],options={opponents:+count,difficulty:skill,kind,humans:[{mode:'child'}]}
const h=createRace(t,createDriver(t),options),g=createRace(t,createDriver(t),options)
const stats=h.rows.map(r=>({id:r.id,body:r.driver.look?.body??0,skill:r.skill,reset:0,drift:0,nitro:0,tow:0,bridge:0,cliff:0,inside:0,pad:0,off:0,hit:0}))
let swaps=0,prev='',frames=0
for(let i=0;i<60*245&&h.phase!=='done';i++){
 h.tick()
 const order=h.order.map(r=>r.id).join()
 if(order!==prev)swaps++
 prev=order
 for(const r of h.rows){
  const k=r.driver.state,a=stats[r.id]
  if(r.driver.finished)continue
  if(k.rescue)a.reset++
  if(k.drifting)a.drift++
  if(k.burn)a.nitro++
  if(k.tow)a.tow++
  if(k.pad)a.pad++
  if(k.upper&&k.grounded)a.bridge++;if(k.airPath==="cliff")a.cliff++
  if(k.impact)a.hit++
  if(k.grass)a.off++
  if(k.offset>2&&Math.abs(k.s-({oasis:686,glacier:570,falls:610})[name])<3)a.inside++
  if((r.stalled>.5||k.grass)&&i%30===0)console.log('off',i,r.id,...[k.s,k.offset,k.speed,r.intent.steer,r.stalled].map(n=>n.toFixed(1)),r.intent.brake,k.burn>0)
 }
 if(i%60===0||h.phase==='done'){
  assert.ok(receiveFrame(g,JSON.parse(JSON.stringify(snapshot(h))),i))
  for(const r of h.rows){
   const b=g.rows[r.id]
   assert.equal(b.score.completed,r.score.completed)
   assert.equal(b.driver.state.grade,r.driver.state.grade)
   assert.equal(b.driver.state.upper,r.driver.state.upper);assert.equal(b.driver.state.airPath,r.driver.state.airPath)
   assert.ok(Math.abs(b.driver.state.tow-r.driver.state.tow)<.001)
  }
  frames++
 }
}
console.log(name,frames,swaps,JSON.stringify(stats.map((a,i)=>({...a,laps:h.rows[i].score.completed,time:h.rows[i].score.time}))))
