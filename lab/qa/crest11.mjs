import {createRace} from '../race.mjs'
import {createDriver} from '../driving.mjs'
import {courses} from '../courses.mjs'
for(const id of process.argv.slice(2)){
 const t=courses[id],d=createDriver(t),k=d.state
 const h=createRace(t,d,{mode:'child',opponents:0,look:{body:14}})
 let off=0,rescues=0
 for(let i=0;i<60*80&&!h.me.score.completed;i++){
  h.tick()
  if(k.rescue){console.log(id,k.s,k.rescue);rescues++}
  if(k.grass)off++
  if((k.grass||k.impact||!k.grounded||Math.abs(k.offset)>3.8)&&i%12===0)console.log(i,Math.round(k.s),k.offset.toFixed(2),k.speed.toFixed(1),k.surface,k.drifting,k.grounded,k.impact)
 }
 console.log(id,h.me.score.completed,h.elapsed,off,rescues)
}
