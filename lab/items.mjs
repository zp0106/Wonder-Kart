// All distances in metres along the racing line. Only boxes introduce inventory.
export const itemRules = {
  boxes: {lanes:[-4.8,-2.4,0,2.4,4.8],respawn:2.5,reach:1.32},
  // Relative sampling weights at the front and back, interpolated by position.
  rocket:{name:'追踪弹',weights:[4,32],hit:.53,speed:62,flight:1.75,range:145,unlocked:.85,targets:['enemy'],blocked:true,retain:.58},
  water:{name:'水炸弹',weights:[12,20],hit:.43,flight:.65,range:12,radius:10,targets:['enemy','ally'],friendly:.5,blocked:true,retain:.64},
  banana:{name:'香蕉皮',weights:[33,4],hit:.55,life:12,radius:1.65,targets:['enemy','ally','self'],friendly:1,blocked:true,retain:.74,slip:1.1},
  shield:{name:'防御护盾',weights:[34,12],life:7,targets:['self']},
  boost:{name:'加速器',weights:[10,29],life:1.65,targets:['self']},
  team:{name:'团队护盾',weights:[20,14],life:5,targets:['ally','self'],teamOnly:true},
  immunity:1.15
}
const ids=Object.keys(itemRules).filter(k=>itemRules[k].weights)
export function rollItem(fraction,team,random=Math.random) {
  const weights=ids.map(id=>{
    const {weights:[front,back],teamOnly}=itemRules[id]
    return teamOnly && !team ? 0 : front+(back-front)*fraction
  })
  let n=random()*weights.reduce((a,b)=>a+b,0)
  for(let i=0;i<ids.length;i++) if((n-=weights[i])<0) return ids[i]
  return 'boost'
}
const relation=(a,b)=>a===b?'self':a.team && a.team===b.team?'ally':'enemy'
const canAffect=(type,a,b)=>itemRules[type].targets.includes(relation(a,b)) && !b.driver.finished && !b.ghost
const position=r=>r.driver.state
const loaded=r=>r.slots[r.selected]

export function createItems(track,race,{random=Math.random,onEvent=()=>{}}={}) {
  const {rows,order}=race
  const {length}=track
  const gap=(a,b)=>b-a-length*Math.round((b-a)/length)
  const boxes=track.boxRows.flatMap(s=>itemRules.boxes.lanes.map(offset=>({s,offset,cooldown:0})))
  const objects=[]
  for(const r of rows) Object.assign(r,{
    slots:[null,null],selected:0,shield:0,boost:0,hit:0,slip:0,immune:0,
    think:0,lock:0,source:null
  })
  function event(r,type,item,other) {onEvent(r.id,type,item,other?.id)}
  function spawn(type,p,life,extra) {
    const o={type,s:p.s,offset:p.offset,duration:life,life,...extra}
    objects.push(o)
    return o
  }
  function strike(o,r) {
    const {type,owner}=o, spec=itemRules[type]
    if(r.immune>0 || !canAffect(type,owner,r)) return false
    const state=position(r)
    spawn('spark',state,.32)
    if(r.shield>0 && spec.blocked) {
      r.shield=0
      event(r,'block',type,owner)
      return true
    }
    const scale=relation(owner,r)==='enemy'?1:spec.friendly
    r.hit=spec.hit*scale
    r.immune=itemRules.immunity
    r.boost=state.boost=state.charge=0
    state.drifting=false
    const body=r.driver.body, v=body.velocity
    const retain=1-(1-spec.retain)*scale
    v.x*=retain
    v.z*=retain
    if(spec.slip) {
      r.slip=(state.offset>0 ? 1 : -1)*spec.slip
      body.angularVelocity.y+=r.slip
    }
    event(r,'hit',type,owner)
    return true
  }

  // Only target opponents ahead in this race. Passing the stripe wraps world coordinates.
  function ahead(r,type) {
    let best, distance=Infinity
    for(const b of rows) {
      const delta=b.score.distance-r.score.distance
      if(delta>0 && delta<distance && canAffect(type,r,b) && relation(r,b)==='enemy') {
        distance=delta
        best=b
      }
    }
    return best
  }
  function swap(r) {
    if((race.phase!=='racing' && race.phase!=='finishing') || r.driver.finished) return
    r.selected=1-r.selected
    event(r,'swap',loaded(r))
  }
  function use(r) {
    const type=loaded(r)
    if(!type || (race.phase!=='racing' && race.phase!=='finishing') || r.driver.finished) return false
    const spec=itemRules[type],p=position(r)
    if(type==='rocket') {
      const next=ahead(r,type)
      const target=next && next.score.distance-r.score.distance<=spec.range ? next : null
      // A leader can fire without lock, so two missiles never block both slots.
      spawn(type,p,target?spec.flight:spec.unlocked,{owner:r,target})
      if(target) event(target,'warning',type,r)
    } else if(type==='water') {
      const target=ahead(r,type)
      const delta=target?target.score.distance-r.score.distance:Infinity
      const lead=delta<=spec.range ? delta : spec.range*.65
      const victim=delta<=spec.range ? position(target) : p
      const travel=lead+Math.max(5,victim.speed)*spec.flight
      spawn(type,p,spec.flight,{owner:r,start:p.s,from:p.offset,travel,to:victim.offset})
    } else if(type==='banana') {
      spawn(type,{s:p.s-2.5,offset:p.offset},spec.life,{owner:r})
    } else if(type==='boost') {
      r.boost+=spec.life
    } else {
      for(const b of rows) if(canAffect(type,r,b)) {
        b.teamShield=type==='team'
        b.shield=Math.max(b.shield,spec.life)
        if(b!==r) event(b,'protect',type,r)
      }
    }
    r.slots[r.selected]=null
    if(r.slots[1-r.selected]) r.selected=1-r.selected
    event(r,'use',type)
    return true
  }

  function pickup(r) {
    const p=position(r)
    if(r.source!==null && Math.abs(gap(p.s,r.source))>3) r.source=null
    if(r.source!==null || !p.grounded || r.slots.every(Boolean)) return
    let best, distance=itemRules.boxes.reach
    for(const box of boxes) {
      if(box.cooldown>0 || Math.abs(gap(p.s,box.s))>1.35) continue
      const lateral=Math.abs(box.offset-p.offset)
      if(lateral<distance) {best=box; distance=lateral}
    }
    if(!best) return
    const slot=loaded(r)?1-r.selected:r.selected
    const type=rollItem(order.indexOf(r)/(rows.length-1),!!r.team,random)
    r.slots[slot]=type
    r.source=best.s
    best.cooldown=itemRules.boxes.respawn
    r.think=.27+(4-r.skill)*.14
    event(r,'pickup',type)
  }

  function animate(o,dt) {
    o.life-=dt
    if(o.type==='banana') {
      for(const b of rows) {
        const p=position(b)
        if(!p.grounded || (b===o.owner && o.duration-o.life<.6)) continue
        if(Math.hypot(gap(o.s,p.s),o.offset-p.offset)<=itemRules.banana.radius && strike(o,b)) return false
      }
    } else if(o.type==='rocket') {
      if(!o.target) {
        o.s=(o.s+itemRules.rocket.speed*dt)%length
        for(const r of rows) {
          const p=position(r)
          if(Math.hypot(gap(o.s,p.s),p.offset-o.offset)<1.3 && canAffect('rocket',o.owner,r)) {
            o.target=r
            o.life=o.duration=itemRules.rocket.flight
            event(r,'warning','rocket',o.owner)
            break
          }
        }
        return o.life>0
      }
      if(o.target.driver.finished) return false
      const p=position(o.target), delta=gap(o.s,p.s), side=p.offset-o.offset
      // The lock, including at point-blank range, always gives a full reaction window.
      if(o.life<=1e-8) {
        strike(o,o.target)
        return false
      }
      const fraction=dt/(dt+o.life)
      o.s=(o.s+delta*fraction+length)%length
      o.offset+=side*fraction
    } else if(o.type==='water') {
      const f=1-Math.max(0,o.life/o.duration)
      o.s=(o.start+f*o.travel)%length
      o.offset=o.from+(o.to-o.from)*f
      if(o.life<=0) {
        spawn('splash',o,.46)
        for(const b of rows) {
          const p=position(b)
          if(Math.hypot(gap(o.s,p.s),o.offset-p.offset)<=itemRules.water.radius) strike(o,b)
        }
      }
    }
    return o.life>0
  }

  // The same inventory and action handlers are used by pilots and humans.
  // Skilled pilots can save a shield for an incoming missile or prioritise an ally.
  function pilot(r) {
    if(r.think>0 || r.lock>0 || r.hit>0) return
    r.think=.12+(4-r.skill)*.125
    if(!r.slots.some(Boolean)) return
    const threat=objects.find(o=>o.type==='rocket' && o.target &&
      (o.target===r || relation(r,o.target)==='ally') && !o.target.shield)
    const enemy=ahead(r,'rocket')
    const distance=enemy?enemy.score.distance-r.score.distance:Infinity
    const p=position(r)
    function priority(type) {
      if(!type) return 0
      if(type==='team') return threat?12:rows.some(b=>canAffect(type,r,b) && !b.shield)?6:0
      if(type==='shield') return r.shield?0:threat?.target===r?11:4
      if(type==='rocket') return distance>itemRules.rocket.range ? Number(r.slots.every(Boolean)) : r.skill>=3 && enemy.shield ? 2 : 7
      if(type==='boost') return r.boost || p.grass || p.speed<5 ? 0 : distance>20?8:5
      if(type==='water') return distance<14 ? 8 : r.slots.every(Boolean) || r.skill<2 ? 2 : 0
      if(type==='banana') {
        const follower=order[order.indexOf(r)+1]
        if(r.skill>=2 && follower && relation(r,follower)==='ally' &&
            r.score.distance-follower.score.distance<10 && !r.slots.every(Boolean)) return 0
        return 5
      }
      return 0
    }
    const a=priority(loaded(r)), b=priority(r.slots[1-r.selected])
    if(!a && !b) return
    if(!a || (r.skill>=2 && b>a)) swap(r)
    if(use(r)) r.lock=.45+(4-r.skill)*.18
  }
  function step(dt) {
    for(const b of boxes) if(b.cooldown>0) b.cooldown=Math.max(0,b.cooldown-dt)
    for(const r of rows) {
      for(const key of timers) if(r[key]>0) r[key]=Math.max(0,r[key]-dt)
      if(!r.hit) r.slip=0
    }
    for(let i=objects.length-1;i>=0;i--) if(!animate(objects[i],dt)) objects.splice(i,1)
    // A car nearer the front reaches a given row of boxes first.
    for(const r of order) {
      if(r.driver.finished || r.ghost) continue
      pickup(r)
      if(r.pilot) pilot(r)
    }
  }
  const timers=['hit','boost','immune','shield','think','lock']
  function apply(r,command) {
    if(r.hit>0) return {...command,drive:false,drift:false,steer:r.slip || command.steer,slide:!!r.slip}
    return r.boost>0 ? {...command,turbo:true} : command
  }
  return {step,apply,boxes,objects,swap:(id=0)=>swap(rows[id]),use:(id=0)=>use(rows[id])}
}
