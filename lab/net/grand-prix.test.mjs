// Real ws sockets on loopback, with a distinct web origin. This measures local
// software and protocol costs only, not the internet, physical devices or TLS.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {setTimeout as sleep} from 'node:timers/promises'
import {WebSocket} from 'ws'
import {attachRooms} from './rooms.mjs'

const origin='http://127.0.0.1:39481'
const base={track:'ranch',ai:0,kind:'team',difficulty:'mixed'}
const ready={type:'profile',info:{name:'车手',mode:'child'},ready:true}
const resume=p=>({type:'resume',code:p.code,token:p.token})

async function wait(predicate,label='room state') {
  const timeout=performance.now()+9000
  while(!predicate()) {
    if(performance.now()>timeout) throw Error('Timeout waiting for '+label)
    await sleep(8)
  }
}

async function fixture(t) {
  const server=createServer()
  const clients=[]
  process.env.WK_ORIGIN=origin
  attachRooms(server,{standalone:true})
  delete process.env.WK_ORIGIN
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{
    for(const c of clients) {clearInterval(c.timer);c.ws.terminate()}
    server.close()
    await once(server,'close')
  })
  const url='ws://127.0.0.1:'+server.address().port
  return async function open(msg,source=origin,path='/family'){
    const ws=new WebSocket(url+path,{origin:source})
    const c={ws,version:0,stamp:0,samples:[],hidden:false}
    clients.push(c)
    c.send=data=>{
      if(ws.readyState===1) ws.send(JSON.stringify({version:c.version,hidden:c.hidden,...data}))
    }
    c.drive=()=>{
      const sent=Math.floor(performance.now())
      c.send({type:'drive',input:{brake:c.brake===true},round:c.round,sent,actions:c.actions})
    }
    ws.on('message',data=>{
      const m=JSON.parse(data)
      if(m.type==='joined') Object.assign(c,m)
      if(m.type==='lobby') {
        Object.assign(c,m)
        c.frame=null
        c.round=null
      }
      if(m.type==='race') {
        if(m.match) c.match=m.match
        c.frame=m.frame
        c.sounds=m.sounds
        c.ack=m.ack
        c.owner=m.owner
        if(m.echo>c.stamp) {
          c.stamp=m.echo
          c.samples.push(performance.now()-m.echo)
        }
        if(c.round!==m.round) {
          c.round=m.round
          c.drive()
        }
      }
    })
    ws.on('close',(_,reason)=>c.reason=reason.toString())
    await once(ws,'open')
    c.send(msg)
    c.timer=setInterval(()=>{if(c.round)c.drive()},100)
    await wait(()=>c.roster || c.frame || c.reason,'joined or rejected')
    return c
  }
}

test('standalone accepts only exact web origin, six digits, host moderation and eight seats',async t=>{
  delete process.env.WK_ORIGIN
  assert.throws(()=>attachRooms(createServer(),{standalone:true}),/WK_ORIGIN/)
  process.env.WK_ORIGIN='http://example.invalid'
  assert.throws(()=>attachRooms(createServer(),{standalone:true}),/WK_ORIGIN/)
  const open=await fixture(t)
  const create={type:'create'}
  await assert.rejects(open(create,'https://example.invalid'),/403/)
  await assert.rejects(open(create,origin,'/room'),/403/)
  assert.equal((await open({type:'join',code:'12345'})).reason,'invalid')
  const a=await open(create)
  assert.match(a.code,/^\d{6}$/)
  const join={type:'join',code:a.code}
  const b=await open(join)
  b.send({type:'remove',id:a.id})
  b.send({type:'settings',settings:{...base,track:'grass'}})
  a.send({type:'remove',id:b.id})
  await wait(()=>b.reason==='removed')
  assert.equal((await open(resume(b))).reason,'expired')
  assert.equal(a.settings.track,'bay')
  a.send({type:'settings',settings:{...base,track:'__proto__'}})
  const guests=await Promise.all(Array.from({length:7},()=>open(join)))
  await wait(()=>a.roster.length===8)
  assert.equal(a.settings.track,'bay')
  assert.equal((await open(join)).reason,'full')
  for(const p of guests) p.send(ready)
  a.send(ready)
  await wait(()=>a.roster.every(p=>p.ready))
  a.send({type:'start'})
  await wait(()=>[a,...guests].every(p=>p.frame?.cars.length===8))
  console.log('PASS eight seats, shared server race and moderation')
})

test('server authority, hidden/return, disconnect recovery, retirement and rematch',async t=>{
  const open=await fixture(t)
  const a=await open({type:'create',settings:base})
  const join={type:'join',code:a.code}
  const b=await open(join)
  b.send(ready)
  b.send({type:'start'})
  await wait(()=>a.roster[1]?.ready)
  assert.equal(a.frame,null)
  a.send(ready)
  await wait(()=>a.roster.every(p=>p.ready))
  a.send({type:'start'})
  await wait(()=>b.frame?.countdown>0 && a.frame?.countdown>0)
  assert.equal(b.match.track,'ranch')
  assert.equal(b.match.humans.length,2)
  assert.equal((await open(join)).reason,'racing')
  const round=b.round
  b.send({type:'data',frame:{winner:1,elapsed:99}})
  await wait(()=>b.frame?.elapsed>.2,'green')
  assert.equal(b.frame.winner,null)
  b.actions=[[1,'swap']]
  b.drive()
  await wait(()=>b.ack===1 && a.frame.cars[1].selected===1,'server-confirmed slot switch')
  await sleep(250)
  assert.equal(b.frame.cars[1].selected,1)
  const t0=b.frame.elapsed
  a.hidden=true
  a.drive()
  await wait(()=>b.owner===b.id && b.frame.cars[0].absent && b.frame.elapsed>t0+.3)
  b.hidden=true
  b.drive()
  await sleep(160)
  const frozen=b.frame.elapsed
  await sleep(250)
  a.hidden=false
  a.drive()
  await wait(()=>b.owner===a.id && !b.frame.cars[0].absent)
  assert.ok(b.frame.elapsed-frozen<.2, 'the all-background interval should not count')
  b.hidden=false
  b.drive()
  await wait(()=>!b.frame.cars[1].absent)
  assert.equal(a.round,round)
  console.log('PASS configuration, countdown, deduplicated swap, role transfer, all-background pause/resume')
  const samples=b.samples.sort((x,y)=>x-y)
  const quantile=f=>Math.round(samples[Math.ceil(f*samples.length)-1])
  console.log('Local control echo including frame wait, samples',samples.length,'P50 ms',quantile(.5),'P95 ms',quantile(.95))
  const t1=b.frame.elapsed
  b.ws.terminate()
  await wait(()=>a.owner===a.id && a.frame.cars[1].absent)
  const resumed=await open(resume(b))
  assert.equal(resumed.id,b.id)
  assert.notEqual(resumed.token,b.token)
  assert.equal((await open(resume(b))).reason,'expired')
  await wait(()=>resumed.round===round && resumed.frame.elapsed>t1 && !resumed.frame.cars[1].absent)
  a.send({type:'leave'})
  await wait(()=>resumed.owner===b.id && resumed.frame.cars[0].retired)
  assert.equal(resumed.frame.cars[0].score[2],null)
  await wait(()=>resumed.frame.elapsed>t1+.5)
  resumed.send({type:'again',round})
  await wait(()=>!resumed.frame && resumed.roster.length===1)
  assert.equal(resumed.roster[0].host,true)
  assert.equal(resumed.roster[0].ready,false)
  resumed.send({type:'settings',settings:{...base,kind:'pure',track:'grass',ai:1}})
  await wait(()=>resumed.settings.ai===1)
  resumed.send(ready)
  resumed.send({type:'start'})
  await wait(()=>resumed.frame && resumed.round!==round)
  assert.equal(resumed.frame.cars.length,2)
  assert.equal(resumed.frame.winner,null)
  assert.equal(resumed.match.humans[0].id,b.id)
  console.log('PASS token rotation, rejoin, host exit without false win, rematch with AI')
})

test('harbor: three human WS seats earn distinct boxes, consume actions once, and see the same two hits',async t=>{
  const open=await fixture(t)
  const host=await open({type:'create',settings:{...base,track:'harbor',kind:'solo'}})
  const join={type:'join',code:host.code}
  const peers=[host,await open(join),await open(join)]
  const look={character:3,body:2,color:5,outfit:3,skin:4}
  for(const [id,p] of peers.entries()) p.send({...ready,info:{...ready.info,
    name:['A·🧑🏽‍🚀 1','   ','海港-7！'][id],look:{...look,speed:999,engine:999}}})
  await wait(()=>host.roster.length===3 && host.roster.every(p=>p.ready))
  // Fix only the item rolls. Every pickup still requires ground contact,
  // proximity to a distinct live box and a free slot.
  const draw=t.mock.method(Math,'random',()=>.01)
  host.send({type:'start'})
  await wait(()=>peers.every(p=>p.match))
  draw.mock.restore()
  assert.deepEqual(host.match.humans.map(p=>p.name),['A·🧑🏽‍🚀 1','车手2','海港-7！'])
  assert.deepEqual(host.match.humans[2].look,look)
  await wait(()=>peers.every(p=>p.frame.cars.filter(c=>c.slots[0]==='rocket').length===2&&p.frame.cars.some(c=>c.slots[0]==='banana')),'three pickups')
  assert.equal(host.frame.boxes.filter(n=>n>0).length,3)
  const [front,middle,rear]=host.frame.order
  for(const i of [middle,rear]){
    const p=peers[i]
    p.actions=[[1,'swap'],[2,'swap'],[3,'use']]
    p.drive()
  }
  await wait(()=>peers.every(p=>[middle,front].every(i=>p.frame.cars[i].hit>0)),'two simultaneous hits')
  for(const p of peers){
    assert.equal(p.sounds.filter(s=>s[3]==='use').length,2)
    for(const [attacker,victim] of [[rear,middle],[middle,front]]) {
      const car=p.frame.cars[victim]
      assert.equal(car.hitType,'rocket')
      assert.ok(car.hitDuration>=car.hit && car.hitDuration>=1)
      assert.equal(p.frame.cars[attacker].slots[0],null)
      for(const event of ['warning','hit'])
        assert.ok(p.sounds.some(([, ,target,key,item,source])=>
          target===victim && source===attacker && key===event && item==='rocket'))
    }
  }
  await wait(()=>peers.every(p=>p.frame.cars.every(c=>!c.hit)),'unfrozen after impact')
})
