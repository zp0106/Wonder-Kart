import {courses} from './courses.mjs'
import {createRace} from './race.mjs'
import {createDriver} from './driving.mjs'
for(const id of process.argv.slice(2)){
 const t=courses[id],h=createRace(t,createDriver(t),{opponents:2,difficulty:3,humans:[{mode:'child'}]})
 const stats=h.rows.map(()=>({reset:0,max:0,off:0,min:null,flight:0,trick:0}))
 for(let i=0;i<60*320&&h.phase!=='done';i++){
  h.tick({})
  for(const {driver:{state:k},id} of h.rows){
   const a=stats[id]
   if(k.rescue&&a.reset++<2)console.log('reset',id,k.s,k.rescue)
   a.max=Math.max(a.max,Math.round(k.speed));a.off=Math.max(a.off,Math.round(Math.abs(k.offset)))
   if(Math.abs(t.at(k.s).curvature)>.04)a.min=Math.min(a.min??Infinity,Math.round(k.speed))
   if(k.flight)a.flight=Math.max(a.flight,Math.round(k.flight*100))
   if(k.cue==='trick'&&a.seq!==k.serial)a.trick++
   a.seq=k.serial
  }
 }
 console.log(id,JSON.stringify(h.rows.map((r,i)=>[r.score.completed,r.score.time,r.driver.state.s,stats[i]])))
}
