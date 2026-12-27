import {falls as t} from '../track.mjs'
import {createDriver} from '../driving.mjs'
import {assisted} from '../pilot.mjs'
for(const x of [-3,4.5,2]){
 const d=createDriver(t),k=d.state
 d.reset(530,x)
 const a=t.at(530).yaw
 d.body.velocity.set(-29*Math.sin(a),0,-29*Math.cos(a))
 const aim={devices:[],at:s=>t.at(s,x)},seen=new Set()
 let length=0
 for(let i=0;i<600;i++){
  const v=d.body.position.clone()
  d.field.time=i/60
  d.step({...assisted(aim,d,{},'child'),drift:false})
  length+=v.distanceTo(d.body.position)
  if(k.cue)seen.add(k.cue)
  if(k.s>=687){
   console.log('530-687 lane',x,'m',length.toFixed(2),'s',((i+1)/60).toFixed(3),'exit km/h',(k.speed*3.6).toFixed(2),[...seen])
   break
  }
 }
}
