import test from 'node:test'
import assert from 'node:assert/strict'
import {oasis as t,track,buildTrack,oasisConfig} from './track.mjs'
import {createDriver} from './driving.mjs'
import {progress} from './race.mjs'
import {lapGuide} from './lap-guide.mjs'
import {stunt} from './stunt.mjs'
import {createEffects} from './kart-effects.mjs'
import {Group,Scene} from 'three'

test('gate count, reverse, rescue, last lap once and free drive',()=>{
  const score=progress(t,t.arch-1),guide=lapGuide(),race={me:{score}}
  let alerts=0
  const seen=new Set()
  assert.equal(guide(null),null)
  for(let i=0;i<t.length*3+5;i++){
    score.update(t.arch+i,i/60)
    if(i===2||i===Math.ceil(t.length)+1){
      score.update(t.arch+i-3,i/60,true)
      score.update(t.arch+i-4,i/60)
      for(let j=3;j>=0;j--)score.update(t.arch+i-j,i/60)
    }
    const lap=guide(race)
    alerts+=Number(lap.alert)
    seen.add(lap.text)
    assert.ok(!guide(race).alert)
  }
  assert.deepEqual([...seen],['剩余3圈','剩余2圈','剩余1圈','已完成'])
  assert.equal(alerts,1)
})
test('real jump reward vs identical ramp with reward disabled, midair rescue and bounce',()=>{
  function run(recover,enabled=true){
    const d=createDriver({...t,jump:{...t.jump,stunt:enabled}}),k=d.state
    d.reset(646,4)
    d.body.velocity.x=29
    let rewards=0,serial=0,flight=false
    for(let i=0;i<167;i++){
      d.step({drive:true})
      if(k.flight&&!flight){
        flight=true
        if(recover)d.recover()
      }
      if(k.serial!==serial&&k.cue==='trick')rewards++
      serial=k.serial
    }
    assert.equal(rewards,enabled&&!recover?1:0)
    if(enabled)assert.ok(flight)
    if(!recover&&enabled){
      assert.ok(k.spent)
      for(const s of [671,672,692,694,717,732]){
        stunt(k,t.at(s),d.body,s!==694,1/60,t.jump,false)
        k.s=s
      }
      assert.equal(k.serial,serial)
      assert.ok(!k.flight&&!k.settle)
    }
    return k.speed
  }
  const a=run(false),b=run(false,false)
  console.log('reward vs normal m/s',a,b)
  assert.ok(a>b+2)
  run(true)
  assert.ok(!track.jump.stunt)
})
test('quicksand costs speed, tyre particles only on surface and grounded',()=>{
  const speed=course=>{
    const d=createDriver(course)
    d.reset(729)
    assert.equal(d.state.surface,course===t?'quicksand':'road')
    for(let i=0;i<162;i++)d.step({drive:true})
    return d.state.speed
  }
  const sand=speed(t),dry=speed(buildTrack({...oasisConfig,strips:[]}))
  console.log('quicksand vs dry m/s',sand,dry)
  assert.ok(sand<dry-2)
  const scene=new Scene(),fx=createEffects(scene),hull=new Group()
  for(const surface of ['puddle','quicksand','road'])for(const grounded of [true,false]){
    fx.emit(hull,{surface,grounded,speed:18,boost:0},1)
    fx.flush()
    assert.equal(scene.children[0].count,grounded&&surface!=='road'?10:0)
  }
})
