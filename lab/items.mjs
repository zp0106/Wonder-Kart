// Distances are measured along the circuit. Only boxes introduce inventory.
export const itemRules = {
  boxes: {lanes:[-4.8,-2.4,0,2.4,4.8],respawn:2.5,reach:1.32},
  // Sampling weights at the front and back are interpolated by rank.
  // A lock always grants its full flight interval, even at point-blank range.
  rocket:{name:'追踪弹',weights:[4,26],hit:1.35,speed:62,flight:1.75,range:145,unlocked:.85,targets:['enemy'],blocked:true,retain:.38},
  water:{name:'水炸弹',weights:[11,18],hit:1.5,flight:1.25,range:15,radius:10,targets:['enemy','ally'],friendly:.5,blocked:true,retain:.42},
  banana:{name:'香蕉皮',weights:[30,4],hit:1.15,life:12,arm:.85,radius:1.65,targets:['enemy','ally','self'],friendly:1,blocked:true,retain:.74,slip:.9},
  shield:{name:'防御护盾',weights:[32,12],life:7,targets:['self']},
  boost:{name:'加速器',weights:[10,24],life:2.2,targets:['self']},
  team:{name:'团队护盾',weights:[18,14],life:5,targets:['ally','self'],teamOnly:true},
  tornado:{name:'龙卷风',weights:[5,15],hit:1.8,speed:52,flight:1.75,range:95,unlocked:1.2,radius:5.6,slip:.35,
    targets:['enemy','ally'],friendly:.5,blocked:true,retain:.47},
  cloud:{name:'乌云',weights:[2,12],hit:2.8,speed:50,flight:1.95,range:320,unlocked:1.2,leader:true,
    targets:['enemy'],blocked:true,retain:.8},
  ice:{name:'冰冻弹',weights:[4,17],hit:1.55,speed:65,flight:1.7,range:115,unlocked:.85,targets:['enemy'],blocked:true,retain:.22},
  super:{name:'超级加速器',weights:[2,22],life:3.2,targets:['self']},
  immunity:1.15
}
const ids=Object.keys(itemRules).filter(k=>itemRules[k].weights)
export function rollItem(fraction,team,random=Math.random) {
  const weights=ids.map(id=>{
    const {weights:[front,back],teamOnly}=itemRules[id]
    if(teamOnly&&!team)return 0
    if(!fraction)return ['shield','banana','team'].includes(id)?front:0
    if(id==='boost'||id==='super')return 2+back*3.4*fraction**4
    const attack=['rocket','water','cloud','ice','tornado'].includes(id)
    return front+(back-front)*fraction+(attack?20*4*fraction*(1-fraction):0)
  })
  let n=random()*weights.reduce((a,b)=>a+b,0)
  for(let i=0;i<ids.length;i++) if((n-=weights[i])<0) return ids[i]
  return 'boost'
}
const relation=(a,b)=>a===b?'self':a.team && a.team===b.team?'ally':'enemy'
const active=r=>!r.driver.finished && !r.ghost && !r.absent && !r.retired
const canAffect=(type,a,b)=>active(b) && itemRules[type].targets.includes(relation(a,b))
const position=r=>r.driver.state
const loaded=r=>r.slots[r.selected]

export function createItems(track,race,{random=Math.random,onEvent=()=>{}}={}) {
  const {rows,order}=race
  const {length}=track
  const gap=(a,b)=>b-a-length*Math.round((b-a)/length)
  const boxes=track.boxRows.flatMap(s=>itemRules.boxes.lanes.map(offset=>({s,offset,cooldown:0})))
  const objects=[]
  for(const r of rows) Object.assign(r,{
    slots:[null,null],selected:0,shield:0,boost:0,superBoost:0,hit:0,hitDuration:0,hitType:'',slip:0,immune:0,
    think:0,lock:0,source:null
  })
  function event(r,type,item,other) {onEvent(r.id,type,item,other?.id)}
  function spawn(type,p,life,extra) {
    const o={upper:!!p.upper,type,s:p.s,offset:p.offset,duration:life,life,...extra}
    objects.push(o)
    return o
  }
  function warn(o,r) {
    if(!!o.upper!==!!position(r).upper)return
    const seat=1<<r.id
    if((o.warned & seat) || !canAffect(o.type,o.owner,r)) return
    o.warned|=seat
    event(r,'warning',o.type,o.owner)
  }
  function strike(o,r) {
    if(!!o.upper!==!!position(r).upper)return
    const {type,owner}=o, spec=itemRules[type]
    if(r.immune>0 || !canAffect(type,owner,r)) return false
    const state=position(r)
    if(r.shield>0 && spec.blocked) {
      r.shield=0
      spawn(r.teamShield?'teamBreak':'shieldBreak',state,.47)
      event(r,'block',type,owner)
      return true
    }
    spawn(type==='ice'?'frost':'spark',state,.36)
    const scale=relation(owner,r)==='enemy'?1:spec.friendly
    r.hitDuration=r.hit=spec.hit*scale
    r.hitType=type
    r.immune=Math.max(itemRules.immunity,r.hit+.25)
    r.boost=r.superBoost=state.boost=state.charge=0
    state.drifting=false
    const body=r.driver.body, v=body.velocity
    const retain=1-(1-spec.retain)*scale
    state.speed*=retain
    v.x*=retain
    v.z*=retain
    if(spec.slip) {
      r.slip=(state.offset>0 ? 1 : -1)*spec.slip*scale
      body.angularVelocity.y+=r.slip
    }
    event(r,'hit',type,owner)
    return true
  }

  // Pick the next enemy ahead, except the rain cloud which seeks the highest
  // ranked opponent in range. Distances are unwrapped at the finish line.
  function ahead(r,type) {
    const spec=itemRules[type]
    let best, distance=Infinity
    for(const b of order) {
      const delta=b.score.distance-r.score.distance
      if(!!position(b).upper===!!position(r).upper && delta>0 && delta<distance && delta<=spec.range && canAffect(type,r,b) && relation(r,b)==='enemy') {
        if(spec.leader) return b
        distance=delta
        best=b
      }
    }
    // In a two-car duel the leader would otherwise waste every homing item.
    // Only counter a close pursuer if there is no legal forward target.
    if(!best && spec.unlocked) {
      for(const b of order) {
        const behind=r.score.distance-b.score.distance
        if(!!position(b).upper===!!position(r).upper && behind>=0 && behind<=40 && behind<distance && canAffect(type,r,b) && relation(r,b)==='enemy') {
          distance=behind
          best=b
        }
      }
    }
    return best
  }
  function swap(r) {
    if((race.phase!=='racing' && race.phase!=='finishing') || r.driver.finished || r.retired || r.absent) return
    r.selected=1-r.selected
    event(r,'swap',loaded(r))
  }
  function use(r) {
    const type=loaded(r)
    if(!type || (race.phase!=='racing' && race.phase!=='finishing') || r.driver.finished || r.retired || r.absent) return false
    const spec=itemRules[type],p=position(r)
    if(spec.unlocked) {
      const target=ahead(r,type)
      // A leader can fire without lock, so two projectiles never clog both slots.
      const o=spawn(type,p,target?spec.flight:spec.unlocked,{owner:r,target:target||null})
      if(target) warn(o,target)
    } else if(type==='water') {
      const target=ahead(r,type)
      const lead=target?target.score.distance-r.score.distance:spec.range*.65
      const victim=target ? position(target) : p
      const travel=lead+Math.max(0,victim.speed)*spec.flight
      const o=spawn(type,p,spec.flight,{owner:r,start:p.s,from:p.offset,travel,to:victim.offset})
      // Fixed splash point lets drivers deliberately leave the projected blast.
      spawn('landing',{s:(p.s+travel)%length,offset:o.to,upper:p.upper},spec.flight)
      if(target) warn(o,target)
    } else if(type==='banana') {
      spawn(type,{s:p.s-2.5,offset:p.offset,upper:p.upper},spec.life,{owner:r})
    } else if(type==='boost' || type==='super') {
      // Super time runs first. Ordinary boost already earned is not overwritten.
      r.boost+=spec.life
      if(type==='super') r.superBoost+=spec.life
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
    if(r.source!==null || r.hit>0 && r.hitType==='tornado' || !p.grounded || r.slots.every(Boolean)) return
    let best, distance=itemRules.boxes.reach
    for(const box of boxes) {
      if(box.cooldown>0 || Math.abs(gap(p.s,box.s))>1.35) continue
      const lateral=Math.abs(box.offset-p.offset)
      if(lateral<distance) {best=box; distance=lateral}
    }
    if(!best) return
    const slot=loaded(r)?1-r.selected:r.selected
    const type=rollItem(order.indexOf(r)/Math.max(1,rows.length-1),!!r.team,random)
    r.slots[slot]=type
    r.source=best.s
    best.cooldown=itemRules.boxes.respawn
    r.think=.27+(4-r.skill)*.14
    event(r,'pickup',type)
  }
  function area(o,center,radius) {
    for(const b of rows) {
      const p=position(b)
      if(Math.hypot(gap(center.s,p.s),center.offset-p.offset)<=radius) strike(o,b)
    }
  }
  function forecast(o,center,radius) {
    for(const b of rows) {
      const p=position(b)
      if(Math.hypot(gap(center.s,p.s+p.speed*o.life),center.offset-p.offset)<=radius) warn(o,b)
    }
  }
  function animate(o,dt) {
    if(o.upper && (o.s<455 || o.s>=556))o.upper=false
    o.life-=dt
    const spec=itemRules[o.type]
    if(o.type==='banana') {
      const age=o.duration-o.life
      for(const b of rows) {
        const p=position(b)
        if(!p.grounded || b.hitType==='tornado' && b.hit>0 || (b===o.owner && age<1.2)) continue
        const delta=gap(p.s,o.s), lateral=Math.abs(o.offset-p.offset)
        if(lateral>spec.radius) continue
        if(delta>=-1 && delta<=Math.max(1,p.speed) && delta>=p.speed*(spec.arm-age)-1) warn(o,b)
        if(age>=spec.arm && Math.hypot(delta,lateral)<=spec.radius && strike(o,b)) return false
      }
    } else if(spec?.unlocked) {
      if(!o.target) {
        o.s=(o.s+spec.speed*dt)%length
        for(const r of rows) {
          const p=position(r)
          if(!!o.upper===!!p.upper && Math.hypot(gap(o.s,p.s),p.offset-o.offset)<1.3 && relation(o.owner,r)==='enemy' && canAffect(o.type,o.owner,r)) {
            o.target=r
            o.life=o.duration=spec.flight
            warn(o,r)
            break
          }
        }
        return o.life>0
      }
      if(!active(o.target)) return false
      const p=position(o.target), delta=gap(o.s,p.s), side=p.offset-o.offset
      if(o.type==='tornado') forecast(o,{s:p.s+p.speed*o.life,offset:p.offset},spec.radius)
      if(o.life<=1e-8) {
        if(o.type==='tornado') {
          spawn('gust',p,.5)
          area(o,p,spec.radius)
        } else strike(o,o.target)
        return false
      }
      const fraction=dt/(dt+o.life)
      o.s=(o.s+delta*fraction+length)%length
      o.offset+=side*fraction
    } else if(o.type==='water') {
      const f=1-Math.max(0,o.life/o.duration)
      o.s=(o.start+f*o.travel)%length
      o.offset=o.from+(o.to-o.from)*f
      forecast(o,{s:o.start+o.travel,offset:o.to},spec.radius)
      if(o.life<=1e-8) {
        spawn('splash',o,.46)
        area(o,o,spec.radius)
        return false
      }
    }
    return o.life>0
  }

  // AI picks up the same boxes, weighs its two ordinary slots, and can react to
  // a forecast for itself or a teammate. Nothing grants it extra inventory.
  function pilot(r) {
    if(r.think>0 || r.lock>0 || r.hit>0) return
    r.think=.12+(4-r.skill)*.125
    if(!r.slots.some(Boolean)) return
    const threatened=who=>!who.shield && objects.some(o=>(o.warned & (1<<who.id)) &&
      (o.type!=='banana' || Math.abs(gap(o.s,position(who).s))<28))
    const myself=threatened(r)
    const p=position(r), full=r.slots.every(Boolean)
    function priority(type) {
      if(!type) return 0
      if(type==='team') return rows.some(b=>canAffect(type,r,b) && threatened(b)) ? 12 :
        rows.some(b=>canAffect(type,r,b) && !b.shield)?6:0
      if(type==='shield') return r.shield?0:myself?11:4
      if(type==='boost' || type==='super') {
        if(r.boost || p.grass || p.speed<5) return 0
        return type==='super'?9:6
      }
      if(type==='banana') {
        const follower=order[order.indexOf(r)+1]
        if(r.skill>=2 && follower && relation(r,follower)==='ally' &&
            r.score.distance-follower.score.distance<10 && !full) return 0
        return 5
      }
      const enemy=ahead(r,type)
      if(!enemy) return full || r.skill<2 ? 2 : 0
      if(r.skill>=3 && enemy.shield) return 2
      const radius=itemRules[type].radius
      if(radius && r.skill>=2 && rows.some(b=>relation(r,b)==='ally' &&
        Math.abs(b.score.distance-enemy.score.distance)<radius)) return full ? 2 : 0
      return radius ? 8 : 7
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
      if(!r.hit) {r.slip=0;r.hitType=''}
    }
    for(let i=objects.length-1;i>=0;i--) if(!animate(objects[i],dt)) objects.splice(i,1)
    for(const r of order) {
      if(!active(r)) continue
      pickup(r)
      if(r.pilot) pilot(r)
    }
  }
  const timers=['hit','boost','superBoost','immune','shield','think','lock']
  function apply(r,command) {
    if(r.hit>0) {
      // One control filter for the authority, solo drivers and AI. Never mutate
      // held inputs. In particular a launch strip cannot override a freeze.
      const steer=command.steer || 0
      const phase=r.hit/r.hitDuration
      const disabled={impaired:true,drive:false,reverse:false,brake:!!command.brake,drift:false,steer:0}
      switch(r.hitType) {
        case 'water': return {...disabled,brake:true}
        case 'ice': return {...disabled,brake:true,steer:.08*steer}
        case 'rocket': return {...disabled,steer:phase>.4 ? 0 : steer*.5}
        case 'tornado': return {...disabled,slide:true}
        case 'banana': return {...disabled,slide:true,steer:.35*steer+r.slip*Math.sin(phase*2*Math.PI)}
        case 'cloud': return {...command,impaired:true,drive:!!command.drive && position(r).speed<17,
          reverse:!!command.reverse && position(r).speed> -3,drift:false,turbo:false}
      }
    }
    return r.boost>0 ? {...command,turbo:true,superTurbo:r.superBoost>0} : command
  }
  return {step,apply,boxes,objects,swap:(id=0)=>swap(rows[id]),use:(id=0)=>use(rows[id])}
}
