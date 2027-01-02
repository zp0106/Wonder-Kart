// Real sockets against both adapters. SQLite uses the unmodified Sites migration.
// This checks D1 statement semantics, not Cloudflare latency or cross-device reach.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { DatabaseSync } from 'node:sqlite'
import { WebSocket, WebSocketServer } from 'ws'
import { attachRooms } from './rooms.mjs'
import { family } from './family.mjs'
import { edgeFamily } from '../edge/family.mjs'

async function fixture(t,edge,pass) {
  const server=createServer()
  const sockets=new Set()
  let db
  if(edge) {
    db=new DatabaseSync(':memory:')
    db.exec(readFileSync(new URL('../edge/drizzle/0000_rooms.sql',import.meta.url),'utf8'))
    db.prepare('INSERT INTO wk_rooms VALUES(?,?,?,?)').run('000123','{}',null,Date.now())
    const store={prepare(sql){
      const statement=db.prepare(sql)
      return {bind(...args){
        return {first:async()=>statement.get(...args),run:async()=>statement.run(...args)}
      }}
    }}
    const hub=new WebSocketServer({server})
    hub.on('connection',ws=>family(ws,edgeFamily(store)))
  } else {
    delete process.env.WK_ORIGIN
    if(pass) process.env.WK_PASS=pass
    else delete process.env.WK_PASS
    attachRooms(server,{legacy:true})
  }
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{
    for(const ws of sockets) ws.terminate()
    server.close()
    await once(server,'close')
    db?.close()
  })
  const host='127.0.0.1:'+server.address().port
  const connect=async(msg,origin='http://'+host)=>{
    const ws=new WebSocket('ws://'+host+'/family',{origin})
    const c={ws,packets:[],send(data){ ws.send(JSON.stringify(data)) }}
    sockets.add(ws)
    ws.on('message',text=>{
      const m=JSON.parse(text)
      if(m.type==='members') c.members=m.members
      if(m.type==='joined') Object.assign(c,m)
      if(m.type==='data') c.packets.push(m)
    })
    ws.on('close',(_,why)=>c.reason=why.toString())
    await once(ws,'open')
    c.send(msg)
    await wait(()=>c.members || c.reason)
    return c
  }
  return {connect,db}
}

async function wait(fn) {
  const end=performance.now()+5000
  while(!fn()) {
    if(performance.now()>end) throw Error('Timeout: '+fn)
    await sleep(3)
  }
}
test('local auth and origin enforcement',async t=>{
  const pass=crypto.randomUUID()
  const {connect}=await fixture(t,false,pass)
  await assert.rejects(connect({type:'create'},'https://invalid.example'),/403/)
  assert.equal((await connect({type:'create'})).reason,'auth')
  assert.equal((await connect({type:'create',pass})).id,0)
})

for(const edge of [false,true]) {
  const name=edge?'SQLite, separate relay instances':'Node ws'
  test(name+' / eight seats, simultaneous joins, isolation, phases, coalescing, resume and leave',async t=>{
    const {connect,db}=await fixture(t,edge)
    const a=await connect({type:'create'})
    const other=await connect({type:'create'})
    assert.match(a.code,/^\d{6}$/)
    assert.equal(a.id,0)
    assert.notEqual(a.code,other.code)
    const join={type:'join',code:a.code}
    const clients=await Promise.all(Array.from({length:7},()=>connect(join)))
    const b=clients[0]
    await wait(()=>a.members.length===8)
    assert.deepEqual(a.members.map(m=>m.id),[0,1,2,3,4,5,6,7])
    assert.equal((await connect(join)).reason,'full')
    const start=performance.now()
    for(const c of clients) c.send({type:'data',data:{id:0,ready:true}})
    await wait(()=>a.packets.length===7)
    assert.deepEqual(a.packets.map(m=>m.id).sort(),[1,2,3,4,5,6,7])
    for(let i=0;i<15;i++) a.send({type:'data',data:{phase:'race',frame:i,payload:'x'.repeat(8192)}})
    await wait(()=>clients.every(c=>c.packets.at(-1)?.data.frame===14))
    console.log(name,'7 ready and final full frame received, combined ms',Math.round(performance.now()-start))
    assert.ok(clients.every(c=>c.packets.every(m=>m.id===0)))
    assert.equal((await connect(join)).reason,'racing')
    assert.deepEqual(other.packets,[])
    b.ws.terminate()
    await wait(()=>a.members.find(m=>m.id===b.id)?.online===false)
    const resume={type:'resume',token:b.token,code:b.code}
    const restored=await connect(resume)
    assert.equal(restored.id,b.id)
    assert.notEqual(restored.token,b.token)
    await wait(()=>restored.packets.at(-1)?.data.frame===14)
    assert.equal((await connect(resume)).reason,'expired')
    const replacement=await connect({type:'resume',token:restored.token,code:b.code})
    await wait(()=>restored.reason==='replaced')
    assert.equal(replacement.id,b.id)
    replacement.send({type:'leave'})
    await wait(()=>a.members.length===7)
    assert.equal((await connect(join)).reason,'racing')
    a.send({type:'data',data:{phase:'results'}})
    await wait(()=>clients[1].packets.at(-1)?.data.phase==='results')
    assert.equal((await connect(join)).reason,'racing')
    a.send({type:'data',data:{phase:'lobby'}})
    await wait(()=>clients[1].packets.at(-1)?.data.phase==='lobby')
    const final=await connect(join)
    assert.equal(final.id,b.id)
    if(db) {
      assert.equal(db.prepare('SELECT count(*) n FROM wk_rooms WHERE code=?').get('000123').n,1)
      const row=db.prepare('SELECT * FROM wk_rooms WHERE code=?').get('f:'+a.code)
      assert.ok(!row.a.includes(a.token) && !row.b.includes(final.token))
    }
    final.send({type:'data',data:{foo:'x'.repeat(1200)}})
    await wait(()=>final.reason==='invalid')
    a.ws.terminate()
    await wait(()=>clients[1].members[0]?.online===false)
    assert.equal((await connect(join)).reason,'room')
    const host=await connect({type:'resume',code:a.code,token:a.token})
    assert.equal(host.id,0)
    await wait(()=>host.packets.some(m=>m.id===clients[1].id && m.data.ready))
    host.send({type:'data',data:{phase:'race',frame:99}})
    await wait(()=>clients[1].packets.at(-1)?.data.frame===99)
    host.send({type:'leave'})
    await wait(()=>clients[1].reason==='expired')
    assert.equal((await connect(join)).reason,'room')
  })
}
