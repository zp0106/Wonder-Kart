import {forest as track} from '../track.mjs'
import {createDriver} from '../driving.mjs'
import {assisted} from '../pilot.mjs'
import assert from 'node:assert/strict'
for(const id of [0,15,16])for(const [start,end] of [[90,221],[380,615]])for(const lane of [-4,4]){
 const d=createDriver(track),k=d.state
 d.setBody(id);d.reset(start,lane)
 const p=track.at(start)
 d.body.velocity.set(-30*Math.sin(p.yaw),0,-30*Math.cos(p.yaw))
 let max=0,air=0,bridge=0,last='',t=0
 const events=[]
 for(;k.s<end&&t<600;t++){
  d.step(assisted(track,d,{drive:true},'expert'))
  assert.ok(!k.rescue,k.rescue)
  max=Math.max(max,d.body.position.y)
  if(!k.grounded)air++
  if(k.grounded&&k.upper)bridge++
  const tag=k.grounded?k.upper?'wood':'road':k.airPath||'air'
  if(last!==tag)events.push([tag,Math.round(k.s),+d.body.position.y.toFixed(2)])
  last=tag
 }
 console.log(JSON.stringify({id,start,lane,time:t/60,max,air,bridge,events}))
 assert.ok(t<600)
 if(lane>0)assert.ok(start===90?air>40:bridge>40)
 else assert.equal(bridge,0)
}
