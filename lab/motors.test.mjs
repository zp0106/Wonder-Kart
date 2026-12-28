// Test-only flat oval: no launch pads, slope, other traffic or boost in the speed trial.
import test from 'node:test'
import assert from 'node:assert/strict'
import { buildTrack, grassland } from './track.mjs'
import { createDriver, tuning } from './driving.mjs'
import { motors } from './motors.mjs'
import { createRace } from './race.mjs'
import { sanitizeLook } from './net/profile.mjs'

const strip=buildTrack({...grassland,legs:[[295],[35,180],[295],[35,180]],
  halfWidth:19,rail:23,hills:[],widen:[],jump:null,obstacles:[],strips:[]})
const gas={drive:true}
const hz=Math.round(1/tuning.dt)
const round=n=>Number(n.toFixed(2))

test('车型 | 原地同发，17 种车身两秒加速及普通极速',()=>{
  const targets=[117,117,117,120,123,126,129,133,138,124,131,126,135,128,137,129,138]
  assert.deepEqual(motors.map(m=>m.speed),targets)
  const runs=[]
  for(const body of motors.keys()) {
    const d=createDriver(strip)
    d.setBody(body)
    assert.equal(d.body.velocity.length(),0)
    let launch,previous
    for(let i=1;i<=7*hz;i++){
      d.step(gas)
      assert.ok(!d.state.thrust && !d.state.rescue && d.state.s<295 && !d.state.grass)
      if(i===2*hz) launch=d.body.velocity.length()*3.6
      if(i===6*hz) previous=d.body.velocity.length()*3.6
    }
    const top=d.body.velocity.length()*3.6
    assert.ok(Math.abs(previous-top)<.05)
    assert.ok(Math.abs(top-targets[body])<(body<3 ? 3 : .5))
    const result=[round(launch),round(top)]
    if(body===1 || body===2) assert.ok(result[0]>=runs[0][0])
    if(body>=3) {const prior=({9:4,11:4,13:11,15:13})[body]??body-1;assert.ok(result.every((speed,j)=>speed>runs[prior][j]))}
    runs.push(result)
  }
  console.log('body 0–16 km/h [2 s, 7 s]',JSON.stringify(runs))
})

test('车型 | 房间按车身计算，外观与客户端自报数值均不改变动力',()=>{
  const seat=look=>({mode:'expert',look:sanitizeLook(look)})
  const humans=[seat({body:0,engine:999999,limit:1000}),seat({body:8}),
    seat({body:8,character:3,outfit:3,color:5,skin:4,engine:0}),seat({body:99})]
  const race=createRace(strip,createDriver(strip),{opponents:3,humans,look:{body:8}})
  for(const r of race.rows) r.controls=gas
  while(race.phase==='countdown') race.tick(gas)
  for(const d of race.drivers) assert.equal(d.body.velocity.length(),0)
  for(let n=0;n<hz*2;n++) race.tick(gas)
  const [stock,flagship,dressed,invalid]=race.drivers
  assert.equal(stock.limit,tuning.limit)
  assert.equal(flagship.limit,138/3.6)
  assert.ok(flagship.state.speed>stock.state.speed*1.2)
  for(const [a,b] of [[flagship,dressed],[stock,invalid]]) {
    assert.equal(a.limit,b.limit)
    assert.ok(Math.abs(a.state.speed-b.state.speed)<1e-6)
  }
})

test('车型 | 同一手动指令实测抓地、转向、漂移、氮气蓄能和松键小喷',()=>{
  function drive(body) {
    const d=createDriver(strip)
    const race=createRace(strip,d,{opponents:0,mode:'expert',look:{body}})
    while(race.phase==='countdown') race.tick()
    race.tick({drive:true,steer:1})
    const {frictionSlip,steering}=d.car.wheelInfos[0]
    for(let i=1;i<115;i++) race.tick(gas)
    for(let i=0;i<41;i++) race.tick({drive:true,steer:.6,drift:true})
    const {charge,speed}=d.state
    assert.ok(charge>=tuning.drift.ready)
    race.tick({drive:false});assert.ok(d.state.jetWindow>0);for(let i=0;i<11;i++) race.tick(gas)
    assert.equal(d.state.thrust,1)
    return [frictionSlip,steering,charge,race.me.nitro,d.state.speed-speed]
  }
  const snow=drive(11),aurora=drive(12)
  console.log('ice karts 11,12 [grip, steer, charge, nitro, jet]',JSON.stringify([snow,aurora]))
  assert.ok(snow[0]>aurora[0] && snow[2]<aurora[2] && snow[4]<aurora[4])
  const results=[0,9,6,10,7,8].map(drive)
  for(let i=1;i<results.length;i++) assert.ok(results[i].every((v,j)=>v>results[i-1][j]))
  console.log('body 0/9/6/10/7/8 [grip, steer rad, charge, nitro, jet delta m/s]',
    JSON.stringify(results.map(row=>row.map(n=>Number(n.toFixed(4))))))
})

test('越野与沙暴在相同起点的路面响应',()=>{
  for(const surface of ['dirt','sand']){
    const course=buildTrack({...strip,legs:[[295],[35,180],[295],[35,180]],strips:[{start:0,end:295,lo:-10,hi:10,surface}]})
    const speeds=[9,10].map(id=>{
      const d=createDriver(course)
      d.setBody(id)
      for(let i=0;i<hz*3;i++)d.step(gas)
      return round(d.state.speed*3.6)
    })
    console.log(surface,'3s km/h',speeds)
    assert.ok(speeds[0]>speeds[1])
  }
})
