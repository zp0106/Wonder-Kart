// Family relay: clients own one leased seat each, the host owns the simulation.
// Carry only the newest self-contained frame per seat, never a backlog of stale input.
import { validCode, freshToken, newCode, bucket } from './core.mjs'

const utf8 = new TextEncoder()
const allowHandshake = bucket(60,2)
const alive = s => s && s.until>Date.now()
const online = s => alive(s) && !s.offline && s.until>Date.now()+21000
const racing = host => ['race','results'].includes(host.data?.phase)
const lease = () => Date.now()+30000
async function digest(token) {
  const bytes = await crypto.subtle.digest('SHA-256',utf8.encode(token))
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}

// A single Node process can notify participants immediately. Edge deployments
// supply the same store interface backed by a shared database across isolates.
export function memoryFamily() {
  const rooms = new Map()
  return {
    create(code,host) {
      for(const [key,room] of rooms) if(!alive(room.seats[0])) rooms.delete(key)
      if(rooms.has(code) || rooms.size>=32) return null
      const seats=[host]
      rooms.set(code,{seats,listeners:new Set()})
      return seats
    },
    read(code) {return rooms.get(code)?.seats},
    save(code,id,previous,seat,joining) {
      const room=rooms.get(code)
      if(!room || room.seats[id]?.h!==previous) return null
      if(joining && (!online(room.seats[0]) || racing(room.seats[0]))) return null
      room.seats[id]=seat
      if(!seat && !id) rooms.delete(code)
      for(const notify of room.listeners) notify()
      return room.seats
    },
    watch(code,notify) {
      const listeners=rooms.get(code)?.listeners
      listeners?.add(notify)
      return ()=>listeners?.delete(notify)
    }
  }
}

export function family(ws,store,pass) {
  const allow=bucket(60,60)
  let code,id,me,closed=false,joining=false,dirty=false,unwatch
  let lastRoster,timer,committed=0,inFlight,queued=false
  const seen=[]
  const deadline=setTimeout(()=>end('invalid'),10000)
  const send=msg=>{
    if(closed || ws.readyState!==1) return
    if(ws.bufferedAmount>131072) return end('rate')
    ws.send(JSON.stringify(msg))
  }

  function end(why) {
    if(closed) return
    closed=true
    clearTimeout(timer)
    clearTimeout(deadline)
    unwatch?.()
    if(ws.readyState===1) ws.close(why==='leave'?1000:1008,why)
    if(!me || why==='replaced' || why==='expired') return
    // Serialize the offline marker behind already submitted updates. A rotated
    // token fences delayed writes from the former socket.
    Promise.resolve(inFlight).catch(()=>{}).then(()=>{
      // A resume uses a new socket and the live client republishes immediately.
      // Keep the room locked during a race without retaining a lost seat's profile.
      const next=why==='leave'?null:{h:me.h,offline:true,until:lease(),
        data:id===0 && racing(me)?{phase:me.data.phase}:undefined}
      return store.save(code,id,me.h,next,false)
    }).catch(()=>{}) // automatically expires if storage is unavailable
  }

  function publish(seats) {
    if(!alive(seats?.[0])) return end('expired')
    if(seats[id]?.h!==me.h) return end('replaced')
    const members=[]
    for(let i=0;i<8;i++) if(alive(seats[i])) members.push({id:i,online:online(seats[i])})
    const roster=JSON.stringify(members)
    if(roster!==lastRoster) {
      lastRoster=roster
      send({type:'members',members})
    }
    for(const member of members) {
      const i=member.id, seat=seats[i]
      if(!member.online || i===id || (i && id) || !seat.data) continue
      const signature=seat.h+':'+seat.seq
      if(seen[i]===signature) continue
      seen[i]=signature
      send({type:'data',id:i,data:seat.data})
    }
  }

  function schedule(ms) {
    clearTimeout(timer)
    timer=setTimeout(flush,ms)
  }
  async function flush() {
    if(closed) return
    if(inFlight) {queued=true; return}
    try {
      const now=Date.now()
      if(dirty || now-committed>3000) {
        committed=now
        dirty=false
        me={...me,until:lease()}
        inFlight=Promise.resolve(store.save(code,id,me.h,me,false))
      } else inFlight=Promise.resolve(store.read(code))
      const seats=await inFlight
      inFlight=null
      if(closed) return
      publish(seats)
      if(closed) return
      if(store.watch) schedule(queued || dirty ? 0 : 3100)
      else {
        const active=seats[0]?.data?.phase==='race'
        // Bound cross-isolate write frequency and queue depth irrespective of FPS.
        schedule(active?90:220)
      }
      queued=false
    } catch { end('service') }
  }

  async function enter(msg) {
    if(!allowHandshake()) return end('rate')
    const resume=msg.type==='resume'
    if(!resume && pass && msg.pass!==pass) return end('auth')
    if(!['create','join','resume'].includes(msg.type)) return end('invalid')
    if(msg.type!=='create' && !validCode(msg.code)) return end('invalid')
    if(resume && !/^[a-f0-9]{48}$/.test(typeof msg.token==='string'?msg.token:'')) return end('expired')
    const token=freshToken(), h=await digest(token)
    const old=resume && await digest(msg.token)
    const slot={h,seq:0,until:lease()}
    let seats
    if(msg.type==='create') {
      code=newCode(new Set())
      id=0
      seats=await store.create(code,slot)
      if(!seats) return end('rate')
    } else {
      code=msg.code
      // A concurrent join can race us for an empty seat. Read the next
      // available seat after a failed compare-and-set instead of overwriting it.
      for(let attempt=0;attempt<8 && !closed;attempt++) {
        const current=await store.read(code)
        if(!alive(current?.[0])) return end(resume?'expired':'room')
        if(resume) {
          id=current.findIndex(s=>alive(s) && s.h===old)
          if(id<0) return end('expired')
          slot.data=current[id].data
        } else {
          if(!online(current[0])) return end('room')
          if(racing(current[0])) return end('racing')
          id=1
          while(id<8 && alive(current[id])) id++
          if(id===8) return end('full')
        }
        seats=await store.save(code,id,current[id]?.h,slot,!resume)
        if(seats) break
        if(resume) return end('expired')
      }
      if(!seats) return end('full')
    }
    if(closed) return store.save(code,id,h,null,false)
    me=slot
    committed=Date.now()
    clearTimeout(deadline)
    send({type:'joined',code,token,id})
    publish(seats)
    if(closed) return
    unwatch=store.watch?.(code,()=>schedule(0))
    schedule(store.watch?3100:80)
  }

  ws.addEventListener('message',event=>{
    if(closed) return
    if(!allow()) return end('rate')
    const raw=event.data
    if(typeof raw!=='string' || utf8.encode(raw).length>(me && id===0?24640:1088)) return end('invalid')
    let msg
    try {msg=JSON.parse(raw)} catch {return end('invalid')}
    if(!msg || typeof msg!=='object' || Array.isArray(msg)) return end('invalid')
    if(!me) {
      if(joining) return end('invalid')
      joining=true
      enter(msg).catch(()=>end('service'))
      return
    }
    if(msg.type==='leave') return end('leave')
    if(msg.type!=='data' || !msg.data || typeof msg.data!=='object') return end('invalid')
    // Ensure a frame can be forwarded and parsed by the database JSON functions.
    try {
      if(utf8.encode(JSON.stringify(msg.data)).length>(id?1024:24576)) return end('invalid')
    } catch { return end('invalid') }
    me={...me,seq:me.seq+1,data:msg.data}
    dirty=true
    if(store.watch) schedule(0)
  })
  ws.addEventListener('close',()=>end('disconnect'))
  ws.addEventListener('error',()=>end('disconnect'))
}
