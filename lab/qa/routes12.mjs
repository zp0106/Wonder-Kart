// Exercise the player input path. Child uses two right taps. Other modes take
// steering/throttle samples from the existing guide, never pose corrections.
import assert from 'node:assert/strict'
import {forest as t} from '../track.mjs'
import {createDriver} from '../driving.mjs'
import {createRace} from '../race.mjs'
import {createPilot} from '../pilot.mjs'
for(const [mode,right] of [['child',false],['child',true],['expert',true],['casual',false]]){
 const d=createDriver(t),k=d.state,h=createRace(t,d,{mode,opponents:0})
 const steer=createPilot(t,right?1:2,3)
 let cliff=0,wood=0,reset=0,air=false,upper=false
 const times=[]
 for(let i=0;i<60*235&&h.phase!=='done';i++){
  const tap=right&&(k.s>85&&k.s<89||k.s>370&&k.s<374)
  const command=mode==='child'?{steer:tap?-1:0}:steer(d,[d])
  h.tick(command)
  if(k.airPath==='cliff'&&!air)cliff++
  if(k.upper&&!upper)wood++
  if(k.rescue)reset++
  if(h.me.score.completed>times.length)times.push(h.elapsed)
  air=k.airPath==='cliff';upper=k.upper
 }
 console.log(JSON.stringify({mode,right,cliff,wood,reset,times}))
 assert.equal(times.length,3)
 if(mode==='child'){assert.equal(reset,0);assert.equal(cliff,right?3:0);assert.equal(wood,right?3:0)}
}
