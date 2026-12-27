// One clock and crate ledger per race. Contact latches belong to each kart.
export const lateral=(d,time)=>d.x+(d.travel?d.travel*Math.sin(time*2*Math.PI/d.period):0)
export function devices(track){
  return {time:0,broken:track.devices.map(()=>0)}
}
export function contact(track,field,k,body,dt,blocked=false){
  k.pad=Math.max(0,k.pad-dt)
  let touching=-1
  for(const [i,d] of track.devices.entries()){
    if(!!k.upper!==!!d.upper)continue
    const pad=d.kind==='pad'
    if(Math.abs(k.s-d.s)>(pad?3:1.85)||!k.grounded) continue
    const launcher=d.kind==="spring"||d.kind==="cliff"
    const dx=k.offset-lateral(d,field.time)
    if(Math.abs(dx)>d.w/2+(pad||launcher?0:.78)) continue
    touching=i
    if(k.touch===i || field.broken[i]>field.time) break
    if(launcher){
      const {yaw}=track.at(d.s),v=body.velocity
      if(blocked||k.airPath||-Math.sin(yaw)*v.x-Math.cos(yaw)*v.z<24||Math.abs(Math.cos(yaw)*v.x-Math.sin(yaw)*v.z)>4)break
      v.y=d.kind==='spring'?11.9:1.6
      k.airPath=d.kind
      k.pad=1.35
      k.cue=d.kind;k.serial++
      break
    }
    k.cue=d.kind
    k.serial++
    if(pad) k.pad=1.25
    else {
      const crate=d.kind==='crate'
      if(crate) field.broken[i]=field.time+9
      const loss=crate?.67:.25
      const v=body.velocity
      v.x*=loss
      v.z*=loss
      k.speed*=loss
      if(!crate){
        const p=track.at(d.s), impulse=dx<0?-6:6
        v.x+=Math.cos(p.yaw)*impulse
        v.z-=Math.sin(p.yaw)*impulse
      }
    }
    break
  }
  k.touch=touching
}
export function safeLane(track,field,k,lane){
  if(!field||track.id==='forest') return lane
  for(const [i,d] of track.devices.entries()){
    const gap=d.s-k.s
    if(gap< -3||gap>36||field.broken[i]>field.time||d.x>8) continue
    if(d.kind==="pad" && track.profile && Math.abs(lane-d.x)>d.w/2+1)continue
    if(d.kind==="pad") return Math.max(d.x-3,Math.min(d.x+3,lane))
    const x=lateral(d,field.time+gap/Math.max(12,k.speed))
    if(Math.abs(x-lane)<d.w/2+1.4) return x>0?-3.6:3.6
  }
  return lane
}
