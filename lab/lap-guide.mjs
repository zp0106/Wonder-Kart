import {laps} from './race.mjs'

// Consume the authority's completed count, never the kart's raw track position.
export function lapGuide(){
  let previous=null
  return race=>{
    if(!race)return null
    const left=Math.max(0,laps-race.me.score.completed)
    const crossing=!race.resumedFrame && previous!==null && previous-left===1
    if(race.resumedFrame)race.resumedFrame=false
    const alert=crossing && left===1
    previous=Math.min(previous??left,left)
    return {left,alert,crossing,text:left?'剩余'+left+'圈':'已完成'}
  }
}
