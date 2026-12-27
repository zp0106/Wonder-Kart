// Only the room server advances the official clocks, physics, pickups and standings.
// All browsers render snapshots. Extrapolation is capped so a stalled socket cannot
// send a kart through the next corner. No client-supplied poses or inventory.
const q=n=>Math.round(n*1000)/1000
const fields=['upper','airPath','s','offset','speed','grounded','grass','charge','slip','drifting','boost','burn','impact','landing','thrust','surface','kick','tow','grade','jetWindow']
const packed=v=>typeof v==='number'?q(v):v
const xyz=p=>[q(p.x),q(p.y),q(p.z)]
export function snapshot(race) {
  const {elapsed,countdown,phase,items,order,winner}=race
  return {broken:race.field?.broken.slice(),elapsed:q(elapsed),countdown:q(countdown),phase,order:order.map(r=>r.id),winner:winner?.id??null,
    cars:race.rows.map(({driver,score,slots,selected,shield,teamShield,boost,hit,hitType,hitDuration,superBoost,nitro,retired,absent})=>{
      const {body,state}=driver
      return {flight:state.flight||undefined,pad:state.pad||undefined,cue:state.cue,serial:state.serial,p:xyz(body.position),v:xyz(body.velocity),r:[...xyz(body.quaternion),q(body.quaternion.w)],
        wheels:driver.car.wheelInfos.map(w=>[q(w.rotation),q(w.steering),q(w.suspensionLength)]),
        state:fields.map(k=>packed(state[k])),score:[q(score.distance),score.completed,score.time],
        slots:slots?.slice(),selected,shield:packed(shield),teamShield,boost:packed(boost),hit:packed(hit),hitType,hitDuration:packed(hitDuration),superBoost:packed(superBoost),
        nitro:Math.floor(nitro*1000)/1000,retired,absent}
    }),
    boxes:items?.boxes.map(b=>q(b.cooldown)),
    objects:items?.objects.map(o=>[o.type,q(o.s),q(o.offset),q(o.life),o.duration,!!o.upper])}
}
function validFrame(race,f) {
  if(!f || !Array.isArray(f.cars) || f.cars.length!==race.rows.length ||
    !Array.isArray(f.order) || f.order.length!==f.cars.length || new Set(f.order).size!==f.order.length ||
    !f.order.every(i=>Number.isInteger(i)&&race.rows[i]) || !Number.isFinite(f.elapsed)) return false
  if(race.items && (f.boxes?.length!==race.items.boxes.length || !Array.isArray(f.objects))) return false
  return f.cars.every(c=>[c.p,c.v,c.r,c.score,c.state,c.wheels].every(Array.isArray) &&
    [...c.p,...c.v,...c.r].every(Number.isFinite) && c.state.length===fields.length && c.wheels.length===4)
}
export function receiveFrame(race,f,now) {
  if(!validFrame(race,f) || f.elapsed<race.elapsed) return false
  if(race.field){
    if(!Array.isArray(f.broken)||f.broken.length!==race.field.broken.length||!f.broken.every(Number.isFinite)) return false
    race.field.broken.splice(0,f.broken.length,...f.broken)
    for(const d of race.drivers) d.field.time=f.elapsed
  }
  if(f.elapsed-race.elapsed>1.5)race.resumedFrame=true
  race.elapsed=f.elapsed
  race.phase=f.phase
  race.countdown=f.countdown
  race.order=f.order.map(i=>race.rows[i])
  race.rank=f.order.indexOf(race.self)+1
  race.winner=race.rows[f.winner]||null
  for(let i=0;i<f.cars.length;i++){
    const c=f.cars[i], row=race.rows[i], {driver,score}=row
    const {body,state,car}=driver
    const jumped=!row.sample || body.position.distanceTo({x:c.p[0],y:c.p[1],z:c.p[2]})>9
    Object.assign(state,{flight:c.flight||0,pad:c.pad||0,cue:c.cue,serial:c.serial})
    row.sample={...c,now}
    body.velocity.set(...c.v)
    body.quaternion.set(...c.r)
    body.quaternion.normalize()
    ;[score.distance,score.completed,score.time]=c.score
    driver.finished=score.time!==null || !!c.retired
    if(jumped || driver.finished) body.position.set(...c.p)
    fields.forEach((k,j)=>{state[k]=c.state[j]})
    c.wheels.forEach(([rotation,steering,suspensionLength],j)=>{
      Object.assign(car.wheelInfos[j],{rotation,steering,suspensionLength})
    })
    row.hitDuration=c.hitDuration??c.hit??0
    for(const k of ['slots','selected','shield','teamShield','boost','hit','hitType','superBoost','nitro','absent','retired']) row[k]=c[k]
  }
  if(race.items) {
    race.items.boxes.forEach((b,i)=>{b.cooldown=f.boxes[i]})
    race.items.objects=f.objects.map(([type,s,offset,life,duration,upper])=>({type,s,offset,life,duration,upper}))
  }
  return true
}
export function smooth(race,now,dt) {
  const blend=1-Math.exp(-24*dt)
  for(const {sample,driver} of race.rows) {
    if(!sample || driver.finished) continue
    const t=Math.min(.18,Math.max(0,(now-sample.now)/1000))
    const b=driver.body.position
    b.x+=(sample.p[0]+sample.v[0]*t-b.x)*blend
    b.y+=(sample.p[1]+sample.v[1]*t-b.y)*blend
    b.z+=(sample.p[2]+sample.v[2]*t-b.z)*blend
  }
}
