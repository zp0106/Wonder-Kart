import test from 'node:test'
import assert from 'node:assert/strict'
import {canyon as t} from './track.mjs'
import {createDriver} from './driving.mjs'
import {createRace} from './race.mjs'
import {snapshot,receiveFrame} from './sync.mjs'
import {lateral} from './devices.mjs'

test('automatic boost outpaces the same straight and cannot stack',()=>{
  function run(track){
    const d=createDriver(track)
    d.reset(40)
    let top=0
    for(let i=0;i<155;i++){d.step({drive:true});top=Math.max(top,d.state.speed)}
    return [top,d.state.serial]
  }
  const on=run(t),off=run({...t,devices:[]})
  console.log('pad vs control, m/s and activations',on,off)
  assert.ok(on[0]>off[0]+2 && on[1]===1 && !off[1])
})
test('obstacles, respawn and authority replication',()=>{
  const setup=()=>createRace(t,createDriver(t),{opponents:1})
  const host=setup(),client=setup()
  host.phase="racing"
  const d=host.drivers[0]
  for(const [i,o] of t.devices.entries()){
    if(o.kind==='pad')continue
    const hit=(time,x)=>{
      d.field.time=host.elapsed=time
      d.reset(o.s,x)
      const yaw=t.at(o.s).yaw
      d.body.velocity.set(-20*Math.sin(yaw),0,-20*Math.cos(yaw))
      d.state.speed=20
      d.step({drive:true})
      return d.state.speed
    }
    const now=i*12
    const v=hit(now,lateral(o,now))
    console.log(o.kind,'20 m/s ->',v)
    assert.ok(v<(o.kind==='crate'?15:7))
    assert.ok(receiveFrame(client,JSON.parse(JSON.stringify(snapshot(host))),now))
    assert.equal(client.me.driver.state.cue,o.kind)
    assert.ok(Math.abs(client.me.driver.state.speed-v)<.001)
    assert.deepEqual(client.field.broken,host.field.broken)
    if(o.kind==='crate'){
      assert.ok(hit(now+1,o.x)>19 && hit(now+9,o.x)<15)
    }
    if(o.kind==='gate')assert.ok(hit(now+1.5,o.x)>19)
    host.recover()
    assert.ok(receiveFrame(client,snapshot(host),now))
    assert.ok(Math.abs(d.state.s-client.me.driver.state.s)<.001)
    assert.ok(t.safePoints.every(s=>Math.abs(s-o.s)>=6))
  }
  assert.ok(setup().field.broken.every(v=>!v))
})

test('two human seats, defensive shield and reciprocal hits on canyon',()=>{
  for(const shooter of [0,1]) for(const shield of [false,true]){
    const opts={kind:'team',opponents:1,humans:[{name:'甲🐪'},{name:'乙!'}]}
    const h=createRace(t,createDriver(t),opts)
    const g=createRace(t,createDriver(t),{...opts,self:1})
    h.phase='racing'
    const victim=1-shooter
    for(const r of h.rows){
      const s=r.id===shooter?90:105
      r.driver.reset(s)
      r.score.distance=s-t.arch
    }
    if(shield){
      h.rows[victim].slots[0]='shield'
      h.items.use(victim)
    }
    h.rows[shooter].slots[0]='rocket'
    h.items.use(shooter)
    for(let n=0;n<106;n++)h.items.step(1/60)
    assert.ok(receiveFrame(g,JSON.parse(JSON.stringify(snapshot(h))),0))
    for(const race of [h,g]){
      assert.equal(race.rows[victim].hit>0,!shield)
      assert.equal(race.rows[victim].shield,0)
    }
  }
})
