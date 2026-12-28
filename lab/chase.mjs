// The boom tracks yaw, not roll. Smooth pitch separately to avoid copying suspension jitter.
import { Vector3 } from 'three'

export function chase(camera,track,limit) {
  let yaw=0, lift=0, focus=0, velocity=0, surge=0
  const aim=new Vector3(), baseNear=camera.near
  return function follow({body,state},dt,snap) {
    const {x,y,z}=body.position
    const q=body.quaternion
    let desired=Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.y*q.y+q.x*q.x))
    // A drifting chassis may face across the exit. Keep the driving line in
    // view by blending toward actual travel, never chasing a spin or reverse.
    if(state.drifting && state.speed>5) {
      const travel=Math.atan2(-body.velocity.x,-body.velocity.z)
      const slip=Math.atan2(Math.sin(travel-desired),Math.cos(travel-desired))
      desired+=Math.max(-.23,Math.min(.23,slip*.62))
    }
    const weight=rate=>snap?1:1-Math.exp(-rate*dt)
    yaw+=Math.atan2(Math.sin(desired-yaw),Math.cos(desired-yaw))*weight(9)
    velocity+=(Math.min(1,Math.abs(state.speed)/limit)-velocity)*weight(3.2)
    const impulse=state.thrust?(.26+.52*state.thrust):state.boost>0?.78:0
    surge+=(impulse-surge)*weight(impulse?12:4)
    const portrait=camera.aspect<=1
    const fov=(portrait?62:56)+velocity*9+surge*3.6
    const dx=Math.sin(yaw),dz=Math.cos(yaw)
    const road=track.nearest(x,z)
    const preview=5+velocity*3
    const ahead=track.nearest(x-preview*dx,z-preview*dz)
    const gap=surge*.33+(portrait?Math.max(7.05,3.14/camera.aspect):6.55)
    const back=track.nearest(x+gap*dx,z+gap*dz)
    if(state.upper){road.y+=4.8;ahead.y+=4.8;back.y+=4.8}
    const ground=road.y
    // Raise the view outside a fence and look over the crest on the landing side.
    const fence=Math.abs(back.offset)>back.rail-.85 ? 1.1:0
    const crest=track.profile?Math.min(1,Math.max(0,(ground-track.at(road.s+43).y)/6)):0
    const targetLift=(state.airPath==="cliff"?1.8:0)+crest*1.65+Math.max(ground+1.95,y+1.8,back.y+2.28+fence)+(portrait?.93:.63)
    lift+=(targetLift-lift)*weight(7.8)
    focus+=(Math.max(ground+.92,y+.29)+(ahead.y-ground)*(track.profile?.31:.64)+crest*.28-focus)*weight(6.4)
    camera.position.set(x+dx*gap,Math.max(back.y+1.85,lift),z+dz*gap)
    camera.lookAt(aim.set(x-2.25*dx,focus,z-2.25*dz))

    // When backing into a rail, clip flags and foliage between the lens and
    // the verge. Limit the cut to leave room for the rear bumper and the
    // ground under the bottom corners, allowing for a 20% rising grade.
    const outside=Math.abs(back.offset)-back.rail
    let near=baseNear
    if (outside>0) {
      const tan=Math.tan(fov*Math.PI/360)
      const pitch=Math.atan2(camera.position.y-focus,gap+2.25)
      const down=Math.sin(pitch)+tan*Math.cos(pitch)
      const clearance=(camera.position.y-back.y-.15)/(down+.2*Math.hypot(1,tan,tan*camera.aspect))
      near=Math.max(baseNear,Math.min(outside,4.4,clearance))
    }
    if (camera.fov!==fov || camera.near!==near) {
      camera.fov=fov
      camera.near=near
      camera.updateProjectionMatrix()
    }
  }
}
