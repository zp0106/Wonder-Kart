import {devices} from './devices.mjs'
import { createDriver, tuning } from './driving.mjs'
import { createItems } from './items.mjs'
import { createPilot, assisted } from './pilot.mjs'

export const laps=3
const names=['你','蓝鲸','紫电','青竹','柠檬','桃子','星河','薄荷']
const dt=tuning.dt
export const nitroSpec={chargeSeconds:1.8,duration:4}
const wrap=(n,len)=>n-len*Math.round(n/len)

// Measure signed progress from the painted stripe, independently of the geometry seam.
// A future alternate route can map its entrances and exits onto the same ordered gates.
export function progress(track,start) {
  const {length,arch,checkpoints}=track
  const at=track.racePosition || (s=>s)
  const gates=[0]
  for(let lap=0;lap<laps;lap++){
    for(const mark of checkpoints) gates.push(length*(lap+mark))
    gates.push(length*(lap+1))
  }
  let previous=at(start), next=0
  const data={distance:wrap(previous-arch,length),completed:0,time:null}
  function update(s,elapsed,recovery=false) {
    if(data.time!==null) return
    const current=at(s)
    const step=wrap(current-previous,length)
    previous=current
    const before=data.distance
    data.distance+=step
    // No credit for being moved forward by a rescue or for skipping a gate.
    if(recovery || step<=0 || step>3) return
    if(before<=gates[next] && data.distance>=gates[next]) {
      if(next>0 && next%(checkpoints.length+1)===0) data.completed++
      if(data.completed===laps) data.time=elapsed-dt*(data.distance-gates[next])/step
      next++
    }
  }
  return Object.assign(data,{update})
}

// Equal-mass, low restitution bumper contacts in the horizontal plane. The ground,
// suspension and wall impulses remain with the individual cannon-es vehicles.
function bump(a,b) {
  const pa=a.body.position, pb=b.body.position
  const dx=pb.x-pa.x,dz=pb.z-pa.z
  const d2=dx*dx+dz*dz
  if(d2>10 || Math.abs(pa.y-pb.y)>1.05) return
  const length=Math.sqrt(d2)
  const nx=length ? dx/length : 1, nz=length ? dz/length : 0
  const along=body=>{
    const q=body.quaternion
    return Math.abs(nx*2*(q.x*q.z+q.w*q.y)+nz*(1-2*(q.x*q.x+q.y*q.y)))
  }
  const depth=2.17+.41*(along(a.body)+along(b.body))-length
  if(depth<=0) return
  const va=a.body.velocity,vb=b.body.velocity
  const closing=nx*(va.x-vb.x)+nz*(va.z-vb.z)
  const impulse=Math.max(0,.56*closing+Math.min(.65,depth*3))
  va.x-=nx*impulse;va.z-=nz*impulse
  vb.x+=nx*impulse;vb.z+=nz*impulse
  const push=Math.min(.18,depth*.41)
  pa.x-=push*nx;pa.z-=push*nz
  pb.x+=push*nx;pb.z+=push*nz
  a.body.aabbNeedsUpdate=b.body.aabbNeedsUpdate=true
  if(closing>tuning.impactThreshold) {
    for(const car of [a,b]) car.state.impact=Math.max(car.state.impact,closing)
  }
}

export function createRace(track,player,options={}) {
  const {opponents=7,mode='casual',difficulty=2,kind='pure'}=options
  if(!['pure','team','solo'].includes(kind) || (kind!=='pure' && !opponents) ||
      (kind==='team' && opponents%2!==1)) throw Error('Invalid race mode or unequal teams')
  if(!Number.isInteger(opponents)||opponents<0||opponents>7) throw Error('Invalid grid size')
  const {humans=[],self=0}=options
  const drivers=Array.from({length:opponents+1},(_,i)=>i===self?player:createDriver(track))
  let seed=options.aiSeed??37
  function pick(n){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return Math.floor(seed/4294967296*n)}
  // Keep the seeded V1.1 draw for legacy bodies. Two equiprobable buckets opt into the new pair.
  function pickBody(){const legacy=pick(15),bucket=seed%17;return bucket<2?15+bucket:legacy}
  const rows=drivers.map((driver,i)=>{
    const slot=i===0?opponents:i-1
    const start=track.arch-5-5.6*Math.floor(slot/2)-(slot%2)*1.2
    driver.reset(start,opponents===0?0:slot%2?2.15:-2.15)
    driver.finished=false
    const skill=difficulty==='mixed' ? (i*3+2)%5 : Number(difficulty)
    const team=kind==='team' ? (i%2?'blue':'red') : null
    const human=humans[i]
    driver.look=human?.look ?? (i===self ? options.look : {body:pickBody(),character:pick(16),color:pick(6),skin:pick(13),outfit:0})
    driver.setBody(driver.look?.body)
    driver.state.burn=0
    return {id:i,name:human?.name??names[i],driver,team,skill,
      nitro:0,mode:human?.mode??mode,controls:{},lastS:driver.state.s,score:progress(track,driver.state.s),
      pilot:i&&!human?createPilot(track,i,skill):null,ghost:0, best:-Infinity, stalled:0}
  })
  const order=rows.slice()
  function compare(a,b){
    const aa=a.score,bb=b.score
    if(aa.time!==null || bb.time!==null) return (aa.time??Infinity)-(bb.time??Infinity) || a.id-b.id
    if(!!a.retired!==!!b.retired) return a.retired?1:-1
    return bb.distance-aa.distance || a.id-b.id
  }
  order.sort(compare)
  const me=rows[self]
  const race={kind,self,me,winner:null,drivers,opponents:drivers.filter(d=>d!==player),rows,order,rank:order.indexOf(me)+1,
    phase:'countdown', countdown:3, elapsed:0, tick, recover, nitro}
  if(kind!=='pure') race.items=createItems(track,race,options)
  if(track.devices) {
    race.field=player.field
    Object.assign(race.field,devices(track))
    for(const d of drivers) d.field.broken=race.field.broken
  }
  let remaining=Math.round(3/dt), steps=0
  function recordRescue(row) {
    const {driver,score}=row
    // The last dry anchor may now be ahead if the kart backed up on grass.
    // Return behind the actual position so a reset never crosses a timing gate.
    if(wrap(driver.state.s-row.lastS,track.length)>1e-6) {
      let behind=Infinity, point=0
      for(const s of track.safePoints) {
        const d=(row.lastS-s+track.length)%track.length
        if(d<behind) {behind=d;point=s}
      }
      const reason=driver.state.rescue,spent=driver.state.spent
      driver.reset(point)
      driver.state.spent=spent
      driver.state.rescue=reason
    }
    row.lastS=driver.state.s
    row.best=-Infinity
    row.stalled=0
    if(race.items) row.hit=row.boost=row.slip=row.superBoost=0
    driver.state.burn=0
    row.ghost=1
    score.update(row.lastS,race.elapsed,true)
  }
  function nitro(id=self) {
    const row=rows[id]
    if(kind!=='pure' || race.phase!=='racing' || row.driver.finished || row.nitro<1) return false
    row.nitro--
    row.driver.state.burn+=nitroSpec.duration
    return true
  }
  function recover(id=self){
    if(race.phase!=='racing' || rows[id].driver.finished) return
    rows[id].driver.recover()
    recordRescue(rows[id])
    order.sort(compare)
    race.rank=order.indexOf(me)+1
  }
  const airborne=r=>r.hitType==='tornado' && r.hit>0
  function tick(raw={}) {
    if(race.phase==='done') return
    if(remaining>0) {
      for(const r of rows){
        const pressed=r.pilot?remaining<=Math.round((.51-r.skill*.09)/dt):r.mode==='child'||(r===me?raw:r.controls).drive
        if(pressed&&!r.held)r.launchAt=remaining*dt
        r.held=pressed
        if(remaining===1){
          const k=r.driver.state
          k.grade=!pressed?'late':r.launchAt>.32&&!(r.mode==='child'&&!r.pilot)?'early':'go'
          if(k.grade==='go')k.kick=.93
        }
      }
      race.countdown=(--remaining)*dt
      if(!remaining) race.phase='racing'
      return
    }
    race.elapsed=++steps*dt
    if(race.field) for(const d of drivers) d.field.time=race.elapsed
    race.items?.step(dt)
    for(const row of rows) {
      const {driver,pilot}=row
      if(driver.finished) continue
      const {state}=driver
      for(const key of ['kick','tow','cool'])state[key]=Math.max(0,state[key]-dt)
      const clean=state.grounded&&!state.grass&&!row.hit&&!state.impact
      if((state.grass||row.hit||state.impact) && steps>6)state.kick=state.tow=0
      const behind=clean && !state.cool && state.speed>14 && drivers.some(d=>{
        if(d===driver||d.finished||d.state.speed<13||!d.state.grounded)return false
        const gap=(d.state.s-state.s+track.length)%track.length
        if(state.upper!==d.state.upper||gap<5||gap>17||Math.abs(d.state.offset-state.offset)>1.8)return false
        const a=driver.body.velocity,b=d.body.velocity
        return driver.body.position.distanceTo(d.body.position)<18 && a.dot(b)>.93*a.length()*b.length()
      })
      state.wake=behind?state.wake+dt:0
      if(state.wake>.56){state.tow=.96;state.cool=3;state.wake=0}
      state.burn=Math.max(0,state.burn-dt)
      if(pilot && ((!track.runs && [0,25,50,75].every(x=>Math.abs(track.at(state.s+x).curvature)<.016)) || track.runs?.some(([a,b])=>state.s>=a&&state.s<b-92)) && !state.burn && !state.grass && !state.drifting && state.speed>15) nitro(row.id)
      row.intent=row.absent ? {brake:true} : pilot ? pilot(driver,drivers) :
        assisted(track,driver,row===me?raw:row.controls,row.mode,race.items && humans.length>1 ? row.id : -1)
    }
    for(const row of rows) {
      const {driver,score}=row
      if(driver.finished) continue
      driver.step(race.items ? race.items.apply(row,row.intent)
        : driver.state.burn>0 ? {...row.intent,turbo:true} : row.intent)
      if(kind==='pure' && driver.state.charging && !driver.state.rescue) row.nitro+=dt*driver.chargeRate/nitroSpec.chargeSeconds
      // Reversing can free an AI from a wall, but alternating drive and reverse
      // must not bypass recovery forever. Only AI with no forward progress qualify.
      if(row.pilot) {
        if(score.distance>row.best+2) {
          row.best=score.distance
          row.stalled=0
        } else if((row.stalled+=dt)>4.5) driver.recover('脱困救援')
      }
      if(driver.state.rescue) recordRescue(row)
      else {
        row.ghost=Math.max(0,row.ghost-dt)
        row.lastS=driver.state.s
        score.update(row.lastS,race.elapsed)
      }
      driver.finished=score.time!==null
    }
    for(let i=0;i<rows.length;i++) {
      if(rows[i].driver.finished || rows[i].ghost || rows[i].absent || airborne(rows[i])) continue
      for(let j=0;j<i;j++) if(!drivers[j].finished && !rows[j].ghost && !rows[j].absent && !airborne(rows[j])) bump(drivers[i],drivers[j])
    }
    order.sort(compare)
    race.rank=order.indexOf(me)+1
    // Finish times are interpolated before choosing the first car, including ties in a tick.
    if(!race.winner && order[0].score.time!==null) race.winner=order[0]
    if(humans.length) {
      // The host keeps simulating for the other drivers after crossing the line.
      if(rows.every(r=>r.driver.finished || r.retired)) race.phase='done'
    } else if(player.finished) race.phase=kind==='team' && order.some(r=>!r.driver.finished) ? 'finishing' : 'done'
  }
  return race
}
