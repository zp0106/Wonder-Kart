// Physics only. Compare identical starts with two control policies. No race save.
import {createDriver} from '../driving.mjs'
import {createPilot,assisted} from '../pilot.mjs'
import {oasis,glacier} from '../track.mjs'
import {execFileSync} from 'node:child_process'
const raw=execFileSync('git',['show','59a63d0567594be258c8e811580b5eab2529e314:lab/track.mjs'])
const prior=await import('data:text/javascript;base64,'+raw.toString('base64'))
function sample(track,mode){
 const d=createDriver(track),k=d.state,ai=createPilot(track,1,mode==='easy'?0:4)
 d.reset(track.arch)
 let lowest=100,highest=0,brakes=0,drift=0,reset=0,moving=false
 const sectors=[]
 for(let i=0;i<60*125;i++){
  d.field.time=i/60
  const input=mode==='child'?assisted(track,d,{},mode):ai(d,[d])
  if(input.brake)brakes++
  d.step(input)
  if(k.rescue)reset++
  if(k.drifting)drift++
  if(track===oasis&&k.s>=(sectors.length+1)*50)sectors.push(+(k.speed*3.6).toFixed(1))
  if(Math.abs(track.at(k.s).curvature)>.015)lowest=Math.min(k.speed,lowest)
  highest=Math.max(k.speed,highest)
  if(k.s>track.length-6)moving=true
  if(moving&&k.s>=track.arch&&k.s<track.arch+2)
   return {seconds:+(i/60).toFixed(2),brakeSec:+(brakes/60).toFixed(2),driftSec:+(drift/60).toFixed(2),reset,turnMinKmh:+(lowest*3.6).toFixed(1),maxKmh:+(highest*3.6).toFixed(1),kmhEach50m:sectors}
 }
 throw Error('lap timeout')
}
for(const [name,t] of [['prior',prior.oasis],['oasis',oasis],['glacier',glacier]]){
 for(const mode of name==='prior'?['child']:['child','easy','hard'])console.log(name,mode,JSON.stringify(sample(t,mode)))
}
