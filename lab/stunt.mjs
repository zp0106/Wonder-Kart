// Only a forward crossing of the approach followed by real wheel separation
// can earn a landing. A reset cancels any flight, including its pending reward.
export function stunt(k,road,body,grounded,dt,jump,impaired){
  const {s,halfWidth,offset}=road
  const upright=1-2*(body.quaternion.x**2+body.quaternion.z**2)
  const legal=!impaired && Math.abs(offset)<halfWidth && k.speed>8 && upright>.82 && !k.rescue
  if(k.s<jump.start && s>=jump.start && s-k.s<2 && grounded && legal && !k.spent) k.approach=true
  if(k.s<jump.rearm && s>=jump.rearm && s-k.s<2) k.spent=false
  if(!legal || s<jump.start || s>jump.end+42 || s<k.s){
    k.approach=false
    k.flight=0
    k.settle=0
    return
  }
  if(k.approach && k.grounded && !grounded && Math.abs(s-jump.lip)<5 && body.velocity.y>0){
    k.approach=false
    k.spent=true
    k.flight=dt
  }else if(k.flight){
    if(grounded){
      if(k.flight>.32 && road.surface==="target" && k.speed>26 && Math.abs(body.velocity.x*Math.cos(road.yaw)-body.velocity.z*Math.sin(road.yaw))<3) k.settle=1
      k.flight=0
    }else k.flight+=dt
  }
  if(k.settle){
    if(grounded && Math.abs(body.velocity.y)<4){
      if(++k.settle>=5){
        k.settle=0
        k.pad=Math.max(k.pad,1.14)
        k.cue='trick'
        k.serial++
      }
    }else k.settle=1
  }
}
