import {laps} from './race.mjs'

// Consume the authority's completed count, never the kart's raw track position.
export function lapGuide(){
  let announced=false
  return race=>{
    if(!race)return null
    const left=Math.max(0,laps-race.me.score.completed)
    const alert=left===1&&!announced
    if(alert)announced=true
    return {left,alert,text:left?'剩余'+left+'圈':'已完成'}
  }
}
