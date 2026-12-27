// One process owns the race, not the browser that happens to manage the room.
// No player identities, credentials or frames are persisted.
import { validCode, freshToken, newCode, bucket } from './core.mjs'
import { createDriver, tuning } from '../driving.mjs'
import { createRace } from '../race.mjs'
import { courses } from '../courses.mjs'
import { snapshot } from '../sync.mjs'

const frameMs=1000*tuning.dt
const visible=p=>p?.ws && !p.hidden
const index=(v,count)=>Number.isInteger(v) && v>=0 && v<count ? v : 0
function profile(p,id) {
  const look=p?.look
  return {id, name:typeof p?.name==='string' && /^[\p{L}\p{N}]{1,10}$/u.test(p.name)?p.name:'车手'+(id+1),
    mode:['child','casual','expert'].includes(p?.mode)?p.mode:'child',
    look:{character:index(look?.character,4),body:index(look?.body,3),color:index(look?.color,6)}}
}
function settings(o) {
  if(typeof o?.track!=='string' || !Object.hasOwn(courses,o.track) ||
    !['pure','solo','team'].includes(o.kind) || o.ai!==index(o.ai,8) ||
    !['mixed','0','1','2','3','4'].includes(o.difficulty)) return null
  return {track:o.track,kind:o.kind,ai:o.ai,difficulty:o.difficulty}
}
function input(k) {
  return {drive:k?.drive===true,brake:k?.brake===true,reverse:k?.reverse===true,
    drift:k?.drift===true,steer:Math.sign(Number.isFinite(k?.steer)?k.steer:0)}
}
function send(p,data) {
  // Frames are self-contained. Skip old frames for a congested receiver.
  if(p.ws?.readyState!==1 || p.ws.bufferedAmount>32000) return
  p.ws.send(JSON.stringify(data))
}
const players=r=>Array.from(r.seats.values())
function elect(r) {
  if(visible(r.owner) || (r.fixedOwner && r.owner)) return
  r.owner=players(r).find(visible) || players(r).find(p=>p.ws) || players(r)[0]
}
function lobby(r) {
  const roster=players(r).map(p=>({...p.info,host:p===r.owner,ready:p.ready,online:!!visible(p)}))
  for(const p of r.seats.values()) send(p,{type:'lobby',roster,version:r.version,settings:r.settings})
}
function publish(r) {
  if(!r.race) return lobby(r)
  const frame=snapshot(r.race)
  for(const p of r.seats.values()) {
    if(!p.ws) continue
    send(p,{type:'race',owner:r.owner.id,round:r.match.round,
      match:p.round!==r.match.round?r.match:undefined,frame,
      echo:p.sent,ack:p.ack,sounds:r.sounds.filter(s=>s[0]>p.seen)})
  }
}
function launch(r) {
  const seats=players(r), count=seats.length+r.settings.ai
  if(!seats.every(p=>p.ready && visible(p)) || count<2 || count>8 ||
    (r.settings.kind==='team' && count%2)) return
  const humans=seats.map(p=>p.info)
  const track=courses[r.settings.track]
  r.match={...r.settings,humans,round:crypto.randomUUID(),opponents:count-1}
  r.sounds=[]
  r.seq=0
  r.race=createRace(track,createDriver(track),{...r.match,onEvent:(...args)=>{
    r.sounds.push([++r.seq,r.race.elapsed,...args])
    if(r.sounds.length>20) r.sounds.shift()
  }})
  for(const [i,p] of seats.entries()) {
    Object.assign(p,{row:r.race.rows[i],ready:false,round:null,seen:0,ack:0,sent:0})
  }
  r.next=performance.now()+frameMs
  r.startBy=performance.now()+5000
}
function drive(r,p,msg) {
  if(msg.round!==r.match.round || !visible(p)) return
  p.round=msg.round
  p.sent=Number.isSafeInteger(msg.sent)?msg.sent:0
  if(Number.isSafeInteger(msg.seen) && msg.seen<=r.seq) p.seen=msg.seen
  const row=p.row
  row.controls=input(msg.input)
  if(!Array.isArray(msg.actions)) return
  for(const pair of msg.actions.slice(-10)) {
    if(!Array.isArray(pair)) continue
    const [seq,key]=pair
    if(!Number.isSafeInteger(seq)||seq<=p.ack) continue
    p.ack=seq
    if(row.driver.finished || r.race.phase!=='racing') continue
    if(key==='recover') r.race.recover(row.id)
    if(key==='nitro') r.race.nitro(row.id)
    if(key==='swap' || key==='use') r.race.items?.[key](row.id)
  }
}

export function raceRooms({roomCode=null,fixedOwner=false}={}) {
  if(roomCode!==null && !validCode(roomCode)) throw Error("Invalid browser room code")
  const rooms=new Map()
  let timer
  const allowJoin=bucket(32,1), allowStart=bucket(8,.5)

  function remove(r,p,reason) {
    const ws=p.ws
    p.ws=null
    ws?.close(1000,reason)
    r.seats.delete(p.id)
    if(!r.seats.size) {
      rooms.delete(r.code)
      if(!rooms.size) {clearInterval(timer);timer=null}
      return
    }
    if(p.row && !p.row.driver.finished) {
      // Keep indices and lap records stable, don't award a finish to a retiree.
      p.row.retired=p.row.absent=p.row.driver.finished=true
    }
    elect(r)
    publish(r)
  }

  function connect(ws) {
    const allow=bucket(48,40)
    const deadline=setTimeout(()=>ws.close(1008,'invalid'),8000)
    let r,p
    const close=reason=>ws.close(1008,reason)
    function enter(m) {
      const resume=m.type==='resume'
      if(!resume && !allowJoin()) return close('rate')
      if(m.type==='create') {
        if(rooms.size>=16) return close('rate')
        const code=roomCode??newCode(rooms)
        if(rooms.has(code)) return close("full")
        r={code,fixedOwner,seats:new Map(),version:0,settings:settings(m.settings)||
          {track:'bay',kind:'team',ai:0,difficulty:'mixed'},lastSend:0}
        rooms.set(code,r)
        if(!timer) {timer=setInterval(tick,1000/120);timer.unref?.()}
      } else {
        if(!['join','resume'].includes(m.type) || !validCode(m.code)) return close('invalid')
        r=rooms.get(m.code)
        if(!r) return close(resume?'expired':'room')
      }
      if(resume) {
        p=players(r).find(seat=>seat.token===m.token)
        if(!p || p.until<performance.now()) return close('expired')
        p.ws?.close(1008,'replaced')
      } else {
        if(r.race) return close('racing')
        if(r.seats.size>=8) return close('full')
        let id=0
        while(r.seats.has(id)) id++
        p={id,info:profile(m.info,id),ready:false}
        r.seats.set(id,p)
      }
      clearTimeout(deadline)
      Object.assign(p,{ws,token:freshToken(),hidden:false,until:Infinity,last:performance.now(),round:null})
      elect(r)
      send(p,{type:'joined',code:r.code,token:p.token,id:p.id})
      publish(r)
    }

    function receive(m) {
      p.last=performance.now()
      if(m.type==='leave') return remove(r,p,'leave')
      const hidden=m.hidden===true
      if(p.hidden!==hidden) {
        p.hidden=hidden
        if(hidden) p.ready=false
        elect(r)
        publish(r)
      }
      if(hidden) return
      if(r.race) {
        if(m.type==='drive') drive(r,p,m)
        else if(m.type==='again' && p===r.owner && m.round===r.match.round) {
          r.match=r.race=null
          r.version++
          for(const seat of r.seats.values()) {seat.row=null;seat.ready=false}
          lobby(r)
        }
        return
      }
      if(m.version!==r.version) return lobby(r)
      if(m.type==='profile') {
        p.info=profile(m.info,p.id)
        p.ready=m.ready===true
      } else if(p!==r.owner) return
      else if(m.type==='settings') {
        const next=settings(m.settings)
        if(!next) return
        r.settings=next
        r.version++
        for(const seat of r.seats.values()) seat.ready=false
      } else if(m.type==='remove') {
        const who=r.seats.get(m.id)
        if(who && who!==p) remove(r,who,'removed')
        return
      } else if(m.type==='start') {
        if(!allowStart()) return send(p,{type:'busy'})
        launch(r)
      } else return
      publish(r)
    }

    ws.on('message',(raw,binary)=>{
      if(ws.readyState!==1) return
      if(!allow()) return close('rate')
      if(binary || raw.length>1536) return close('invalid')
      let m
      try {m=JSON.parse(raw.toString())} catch {return close('invalid')}
      if(!m || typeof m.type!=='string') return close('invalid')
      if(!p) enter(m)
      else if(p.ws===ws) receive(m)
    })
    ws.on('close',()=>{
      clearTimeout(deadline)
      if(!p || p.ws!==ws) return
      p.ws=null
      p.ready=false
      p.until=performance.now()+30000
      elect(r)
      publish(r)
    })
  }

  // 60 Hz fixed-step physics, 20 Hz complete snapshots. If every browser
  // disappears, freeze until a foreground participant resumes or leases expire.
  function tick(){
    const now=performance.now()
    for(const r of rooms.values()) {
      for(const p of r.seats.values()) {
        if(!p.ws && p.until<=now) remove(r,p,'expired')
        else if(p.ws && now-p.last>12000) p.ws.terminate()
      }
      if(!r.seats.size) continue
      let period=1000
      if(r.race && r.race.phase!=='done') {
        const seats=players(r)
        for(const p of seats) p.row.absent=!visible(p) || now-p.last>1600 || p.round!==r.match.round
        if((!r.fixedOwner || visible(r.owner)) && seats.some(p=>!p.row.absent) &&
          (now>r.startBy || seats.every(p=>p.round===r.match.round))) {
          period=50
          r.next=Math.max(r.next,now-frameMs*6)
          while(now>=r.next) {
            r.race.tick(r.race.me.controls)
            r.next+=frameMs
          }
        } else r.next=now+frameMs
      }
      if(now-r.lastSend>=period) {
        publish(r)
        r.lastSend=Math.max(r.lastSend+period,now-8)
      }
    }
  }
  return {connect,dispose(){clearInterval(timer)}}
}
