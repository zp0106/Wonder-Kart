import {createDriver} from '../driving.mjs'
import {createRace} from '../race.mjs'
import {assisted} from '../pilot.mjs'
import {courses} from '../courses.mjs'
import {buildTrack,grassland} from '../track.mjs'
import {rollItem} from '../items.mjs'
import assert from 'node:assert/strict'
const straight=buildTrack({...grassland,legs:[[480],[40,180],[480],[40,180]],halfWidth:7,rail:12,hills:[],widen:[],jump:null,obstacles:[],strips:[]})
const f=n=>+n.toFixed(3)
function run(t,s,boost,body=0){
 const d=createDriver(t),k=d.state
 d.setBody(body);d.reset(s)
 const a=t.at(s).yaw
 d.body.velocity.set(-30*Math.sin(a),0,-30*Math.cos(a))
 let peak=0,brake=0,hit=0,frames=0
 for(let i=0;i<240;i++){
  if(d.field)d.field.time=i/60
  k.burn=boost?4-i/60:0
  const c=assisted(t,d,{},'child')
  d.step({...c,turbo:boost})
  peak=Math.max(peak,k.speed)
  brake+=+!!c.brake;hit+=+!!(k.impact||k.rescue);frames+=+(k.thrust===3)
 }
 return [f(k.s-s),f(peak*3.6),frames,brake,hit]
}
console.log('4s / initial 30 m/s: distance along centre, peak km/h, powered, braking, impact/rescue frames')
if(process.argv[2]){const t=courses[process.argv[2]];for(const [s] of t.runs)console.log(t.id,s,run(t,s,false),run(t,s,true))}else{
for(const body of [0,13,14])console.log('flat',body,run(straight,10,false,body),run(straight,10,true,body))
for(const t of Object.values(courses))for(const [s] of t.runs??[])console.log(t.id,s,run(t,s,false),run(t,s,true))
for(const ticks of [6,12])for(const smooth of [false,true]){
 const d=createDriver(straight),k=d.state
 d.body.velocity.z=-(k.speed=100/3.6)
 let hit=0,center=null,offset
 for(let i=0;i<60;i++){
  const c={drive:true,steer:i<ticks?1:0}
  d.step(smooth?assisted(straight,d,c,'expert'):c)
  if(i===ticks-1)offset=k.offset
  if(i>=ticks&&center===null&&Math.abs(d.car.wheelInfos[0].steering)<.001)center=f((i-ticks+1)/60)
  if(k.impact)hit++
 }
 console.log('turn',ticks/60,smooth?'ramp':'raw','release / 1s m / center s / impact frames',f(offset),f(k.offset),center,hit)
}
for(const start of [100,12,0]){
 const d=createDriver(straight),r=createRace(straight,d,{opponents:0,mode:'expert'})
 for(let i=180;i>0;i--)r.tick({drive:i<=start})
 for(let i=0;i<60;i++)r.tick({drive:true})
 console.log('start',d.state.grade,f(d.state.speed),f(r.me.score.distance))
}
for(const mode of ['casual','expert','child']){
 const d=createDriver(straight),r=createRace(straight,d,{opponents:0,mode})
 while(r.phase==='countdown')r.tick()
 for(let i=0;i<115;i++)r.tick({drive:true})
 for(const steer of [1,-1]){
  for(let i=0;i<19;i++)r.tick({drive:true,steer,drift:true})
  r.tick({})
  const k=d.state,before=k.speed,win=k.jetWindow
  for(let i=0;i<9;i++)r.tick({drive:true})
  console.log('point',mode,steer,f(win),f(k.boost),f(k.speed-before),f(r.me.nitro))
 }
}
for(const team of [false,true])for(const rank of [0,.5,1]){
 const counts={}
 for(let i=0;i<10000;i++){
  const id=rollItem(rank,team,()=>i/10000);counts[id]=(counts[id]??0)+1
 }
 console.log('pool',team,rank,JSON.stringify(counts))
}
const r=createRace(straight,createDriver(straight),{humans:[{mode:'expert'},{mode:'expert'}],opponents:1})
while(r.phase==='countdown')r.tick()
for(const row of r.rows){
 row.driver.reset(80+row.id*10);row.driver.body.velocity.z=-29;row.controls={drive:true}
}
let count=0
for(let i=0;i<140;i++){
 r.tick({drive:true})
 count+=+(r.me.driver.state.tow>0)
}
console.log('tow active frames / distance gain',count,f(r.rows[0].driver.state.s-r.rows[1].driver.state.s+10))
assert.ok(count>0&&count<60)
}
