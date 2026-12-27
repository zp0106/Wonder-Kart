import {safeLane} from './devices.mjs'
// Steering, assists and rivals provide only driver commands. All vehicles use driving.tuning.
import { tuning } from './driving.mjs'
import { itemRules } from './items.mjs'

const clamp = n => Math.max(-1,Math.min(1,n))
const gap = (a,b,len) => (b-a+1.5*len)%len-.5*len
const skills = [
  // Nominal corner speed, braking distance, reaction steps and drift practice
  [20,30,8,false], [23,26,7,false], [26,22,5,false], [29,19,4,true], [32,16,3,true]
]
// Once a driver chooses the fork, steer towards that ribbon through the
// whole turn. Both lines use normal throttle, steering, tyre forces and gates.
function fork(track,driver,choose) {
  const cut=track.shortcut
  if(!cut) return false
  const {s,offset,rescue}=driver.state
  if(rescue || s<cut.start-12 || s>=cut.end) driver.takeCut=false
  else if(s<cut.start+16 && choose) driver.takeCut=true
  else if(s>=cut.split && s<=cut.merge) driver.takeCut=offset/cut.offset>.6
  return !!driver.takeCut
}

function guide(track,driver,lane,cut=false) {
  const {state,body}=driver
  const speed=Math.abs(state.speed)
  const look=(track.profile?8:12)+.12*speed+(track.profile && driver.pilotLook?2.5:0)
  if(!cut && !driver.pilotLook) lane=safeLane(track,driver.field,state,lane)
  const next=track.at(state.s+look,cut ? track.at(state.s+look).pier??0 : lane)
  const dx=body.position.x-next.x, dz=body.position.z-next.z
  const q=body.quaternion, v=body.velocity
  const yaw=speed>5 && state.speed>0 ? Math.atan2(-v.x,-v.z)
    : Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.y*q.y+q.x*q.x))
  const error=Math.atan2(dx,dz)-yaw
  // Pure pursuit with a lookahead that grows with speed.
  const available=driver.steeringAt?.(speed) ?? tuning.steering/(1+tuning.steeringSpeedScale*Math.min(tuning.limit,speed)**2)
  const steer=Math.cos(error)<0 ? Math.sign(Math.sin(error))
    : clamp(4*tuning.halfBase*Math.sin(error)/(Math.max(3,Math.hypot(dx,dz))*available))
  return { steer, bend:next.curvature, wrong:Math.cos(error)<-.4 }
}

function driftTurn(driver,steer,bend) {
  const k=driver.state
  return k.speed>15 && !k.grass && Math.abs(k.offset)<4.5 &&
    Math.abs(steer)>.24 && bend*steer>0
}

// Multiple children following the exact centre line would compete for just
// one box in each row, even on an otherwise empty track. Ease towards distinct
// real boxes near the row. Manual steering and chosen shortcuts take priority.
const boxLanes=[...itemRules.boxes.lanes].sort((a,b)=>Math.abs(a)-Math.abs(b) || b-a)
// Start on either side of centre to match the two front-row lanes.
boxLanes.splice(2,0,boxLanes.shift())
function boxLane(track,s,seat) {
  for(const row of track.boxRows) {
    const distance=gap(s,row,track.length)
    if(distance< -42 || distance>35) continue
    const lane=boxLanes[seat%boxLanes.length]
    const limit=track.at(row).halfWidth-1
    return Math.sign(lane)*Math.min(limit,Math.abs(lane))*
      Math.min(1,(35-distance)/16,(42+distance)/42)
  }
  return 0
}

function envelope(track,s,skill){
  let cap=45
  for(let d=0;d<=68;d+=5){
    const p=track.at(s+d),r=1/Math.abs(p.curvature)
    if(!p.curvature || (r>72 && p.surface!=="ice"))continue
    const v=Math.min(35,Math.sqrt(r)*4.15)+skill*.6-(p.surface==="ice"?3:0)
    cap=Math.min(cap,Math.sqrt(v*v+2*11*Math.max(0,d-3)))
  }
  return cap
}

export function assisted(track,driver,raw,mode,itemSeat=-1) {
  const k=driver.state, sign=Math.sign(raw.steer||0)
  k.heldFor=sign && sign===k.turnSign?k.heldFor+tuning.dt:0
  k.turnSign=sign
  if(mode!=="child" && Math.abs(raw.steer)===1 && !raw.drift && k.speed>8){
    const gain=Math.min(1,.042+Math.pow(k.heldFor/.52,1.9))
    raw={...raw,steer:raw.steer*gain}
  }
  if(mode!=='child' && (raw.drift||k.drifting||k.jetWindow))raw={...raw,manualJet:true}
  if (mode==='expert' || raw.reverse || k.speed<-.5) return raw
  const manual=raw.steer??0
  const cut=fork(track,driver,manual*track.shortcut?.offset<0)
  const child=mode==='child'
  const s=driver.state.s
  const safe=track.id==="forest" && (s>65&&s<205||s>346&&s<620)||track.id==="glacier" && s>488 && s<637 || track.id==="falls" && s>515 && s<674 || track.id==="oasis" && s>620 && s<718
  // A deliberate touch chooses the right fork. No input defaults to the safe left path.
  const forkZone=track.id==='forest'&&(s>65&&s<205||s>346&&s<620)
  if(!forkZone)k.forestRight=false
  else if(child&&manual)k.forestRight=manual<0
  const lane=child && !manual && !cut ? forkZone&&k.forestRight?4:safe ? -3 : itemSeat>=0 ? boxLane(track,s,itemSeat) : 0 : 0
  const {steer,bend}=guide(track,driver,lane,cut)
  const help=child ? (manual ? .54 : 1) : (manual ? .13 : .32)
  const command=manual*(1-help)+steer*help
  if(child && track.profile && driver.state.speed>envelope(track,driver.state.s,1))return {...raw,drive:false,brake:true,steer:command}
  return {...raw, drive:raw.drive || (child && !raw.brake),
    steer:command, drift:raw.drift || (child && k.surface!=="ice" && track.at(s+12).surface!=="ice" && !cut && !raw.brake && driftTurn(driver,command,bend))}
}

export function createPilot(track,index,skill) {
  const [corner,braking,interval,canDrift]=skills[skill]
  const home=index%2 ? -1.95 : 1.95
  let aim=home, lane=home, goal=home, hold=0, tick=0, command={}, reverse=0, trapped=0
  const {dt}=tuning
  return (driver,drivers)=>{
    const {state:k}=driver
    if (k.rescue) {tick=hold=reverse=trapped=0;aim=lane=goal=home}
    if (tick++%interval) return command
    const elapsed=interval*dt
    hold-=elapsed
    const speed=k.speed
    const soon=track.at(k.s+braking)
    const road=track.at(k.s)
    const bend=soon.curvature || road.curvature
    const style=Math.sin(k.s*.033+index*7.1)
    let target=bend ? corner + style*1.1 + (index%3-1)*.8 : 28+skill*1.3+style
    const traffic=[]
    for (const other of drivers) {
      if(other===driver || other.finished) continue
      const b=other.state
      if(track.id==="forest" && (k.upper!==b.upper || Math.abs(driver.body.position.y-other.body.position.y)>1.05))continue
      const ds=gap(k.s,b.s,track.length)
      if(ds>-8 && ds<29) traffic.push({ds,lateral:b.offset,speed:b.speed})
    }
    // Commit before the split. Alternate lines to avoid bunching, and take
    // the shorter route to pass a slower rival unless the entry is occupied.
    const side=Math.sign(track.shortcut?.offset)
    const blocked=traffic.some(t=>t.ds>-4 && t.ds<14 && t.lateral*side>3)
    const pass=traffic.some(t=>t.ds>0 && t.speed<speed-2)
    const cut=fork(track,driver,!blocked && (pass || (index%2 && skill>=2)))
    if(cut) target=Math.min(target,22+skill*1.7)
    // Pick the least obstructed passing line. Commit briefly instead of weaving.
    if(hold<=0) {
      const preference=home*.68+style*.7-Math.sign(bend)*1.1
      let best=Infinity
      for(const option of [-3.45,0,3.45,preference]) {
        let cost=Math.abs(option-preference)*.6 + Math.abs(option-goal)*.95
        // Prefer dry tarmac over the slick inside apex when space permits.
        if(track.strips) {
          const surface=track.at(k.s+18,option).surface
          if(surface==='wet') cost+=7
          if(surface==='quicksand' && skill>=2) cost+=3
          if(surface==='launch' && skill>=2) cost-=3
        }
        for(const t of traffic) {
          const clearance=Math.abs(t.lateral-option)
          if (clearance>=2.85) continue
          const catchUp=Math.max(0,speed-t.speed)
          const near=t.ds<=Math.min(23,10+catchUp*.75)
          cost+=(2.85-clearance)*(near?5:1.1)
        }
        if(cost<best) { best=cost; goal=option }
      }
      hold=.64
    }
    for(const t of traffic) {
      if(t.ds<0 || Math.abs(t.lateral-k.offset)>2.2) continue
      const room=t.ds-3.6
      if(room<Math.max(1,(speed-t.speed)*.45)) target=Math.min(target,Math.max(0,t.speed+room*.7))
    }
    lane+=clamp((goal-lane)/(elapsed*4.6))*elapsed*4.6
    // The timber bridge narrows before a reverse bend. Set up before the crest.
    const approach=track.id==="harbor" && k.s>298 && k.s<536 || track.id==="ranch" && k.s>112 && k.s<393
    if(approach){
      target=Math.min(target,cut?20+skill:22+skill)
      lane=Math.max(-1.65,Math.min(1.65,lane))
    }
    if(track.profile){
      if((k.burn>0||k.pad>0||k.boost>0)&&target>22)target=44
      target=Math.min(target,envelope(track,k.s,skill*.55))
      if(track.id==='forest'&&(k.s>57&&k.s<205||k.s>343&&k.s<620))
        lane=skill>=2&&index%2&&!k.rescue?4:-3.7
      if(track.id==='falls' &&k.s>514&&k.s<670)lane=skill>=2&&index%2?4:-3
      if(bend && track.id!=='falls')lane=Math.max(-1.8,Math.min(1.8,lane))
      if(track.id==="oasis" && k.s>617 && k.s<770)lane=skill>=3&&(index+Math.floor(driver.field.time/65))%2?4:-3
      if(track.id==="glacier" && k.s>482 && k.s<647){
        const inside=skill>=3&&(index+Math.floor(driver.field.time/65))%2
        lane=inside?4:-3

      }
    }
    // Rate-limit a lane change independently of the road tangent. A sudden
    // transition from avoidance to the opposite racing line used to spin
    // high-grip cars on grades and when exiting a boost pad.
    driver.pilotLook=!!track.profile||track.id==='canyon'
    if(driver.pilotLook){
      const wanted=k.grass?0:safeLane(track,driver.field,k,lane)
      aim+=clamp((wanted-aim)/(elapsed*6.4))*elapsed*6.4
    }
    const line=guide(track,driver,k.grass?0:driver.pilotLook?aim:lane,cut)
    if(k.grass || line.wrong) target=12
    else if(!cut && Math.abs(line.steer)>.93 && speed>20) target=Math.min(target,23)
    trapped = speed<1 && command.drive ? trapped+elapsed : 0
    if(trapped>1.1) {reverse=driver.pilotLook?1.32:.68; trapped=0}
    if(reverse>0) {
      reverse-=elapsed
      return command={reverse:true,steer:-line.steer}
    }
    const brake=speed>target+(track.profile?.55:1.6) && (!!track.profile||approach||k.boost<=0)
    command={drive:speed<target && !brake,brake,steer:line.steer,
      drift:canDrift && (!driver.pilotLook || (Math.abs(line.bend)>.015 && Math.abs(line.steer)<.87 && Math.abs(road.slope)<.12)) && k.surface!=="ice" && !cut && !brake && driftTurn(driver,line.steer,line.bend)}
    return command
  }
}
