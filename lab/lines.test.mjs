import test from 'node:test'
import assert from 'node:assert/strict'
import {oasis,glacier,buildTrack} from './track.mjs'
import {glacierConfig} from './ridge.mjs'
import {createDriver} from './driving.mjs'
import {lapGuide} from './lap-guide.mjs'
test('rejoining on the final lap never replays the warning',()=>{
 const guide=lapGuide(),race={me:{score:{completed:2}}}
 assert.equal(guide(race).alert,false)
 race.me.score.completed=1;guide(race)
 race.me.score.completed=2
 assert.equal(guide(race).alert,false)
})
function trial(t,s,end,offset,speed,time=0){
 const d=createDriver(t),k=d.state
 d.reset(s,offset)
 d.body.velocity.x=speed
 let hit=false,won=false
 for(let i=0;i<600;i++){
  d.field.time=time+i/60
  d.step({drive:true})
  hit||=k.cue==='gate'
  won||=k.cue==='trick'
  if(k.s>=end)return {time:+(i/60).toFixed(3),hit,won,speed:+k.speed.toFixed(2)}
 }
 throw Error('blocked')
}
test('technical line, miss and main over identical sector',()=>{
 const fast=trial(oasis,646,770,4,29),main=trial(oasis,646,770,-4,29),miss=trial(oasis,646,770,0,29)
 const slow=trial(oasis,670,770,4,9)
 console.log('oasis',JSON.stringify({fast,main,miss,slow}))
 assert.ok(fast.won&&!slow.won&&!miss.won&&!main.won&&fast.time<main.time&&main.time<miss.time)
 const gate=[0,1,2,3].map(time=>trial(glacier,529,640,4,29,time)),safe=trial(glacier,529,640,-4,29)
 console.log('glacier',JSON.stringify({gate,safe}))
 assert.ok(!safe.hit&&gate.some(g=>g.hit&&g.time>safe.time)&&gate.some(g=>!g.hit&&g.time<safe.time))
})
test('same speed, brake and steering input on ice and dry road',()=>{
 const dry=buildTrack({...glacierConfig,strips:[]})
 function run(t,id){
  const d=createDriver(t)
  d.setBody(id);d.reset(524,3);d.body.velocity.x=25
  for(let i=0;i<21;i++)d.step({brake:true,steer:.55})
  return [+d.state.speed.toFixed(3),+d.state.offset.toFixed(3)]
 }
 const rows=[0,8,11,12].map(i=>[i,run(dry,i),run(glacier,i)])
 console.log('dry/ice m/s,offset',JSON.stringify(rows))
 assert.ok(rows[0][2][0]>rows[0][1][0]&&rows[2][2][0]<rows[0][2][0])
})
test('missed remote lap during a disconnect does not alert on resume',()=>{
 const race={me:{score:{completed:1}}},guide=lapGuide()
 guide(race)
 race.resumedFrame=true
 race.me.score.completed++
 assert.ok(!guide(race).alert&&!guide(race).alert)
})
