import assert from 'node:assert/strict'
import {test} from 'node:test'
import {EventEmitter} from 'node:events'
import {createVerifiedLink,createPairedSocket} from './paired-transport.mjs'
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function wait(fn){for(let i=0;i<400;i++){if(fn())return;await sleep(5)}throw Error('not ready')}
function channels(){
  const a=new EventEmitter(),b=new EventEmitter()
  for(const [x,y] of [[a,b],[b,a]]){
    x.open=true;x.dataChannel={bufferedAmount:0}
    x.send=msg=>queueMicrotask(()=>{if(x.open&&y.open)y.emit('data',structuredClone(msg))})
    x.close=()=>{if(x.open){x.open=y.open=false;x.emit('close');y.emit('close')}}
  }
  return [a,b]
}
test('verified live channel is reused even if guest game loads first',async()=>{
 const [rawHost,rawGuest]=channels(),hostLink=createVerifiedLink(rawHost),guestLink=createVerifiedLink(rawGuest)
 const hs={hosting:true,room:'123456',subscribe(fn){fn(hostLink);return()=>{}}},gs={hosting:false,room:'123456',guestLink}
 const guest=createPairedSocket(gs,'join','123456')
 let gj,gr,hj,hr,host
 try{
  guest.onopen=()=>guest.send(JSON.stringify({type:'join',code:'123456',info:{name:'Guest',mode:'child'}}))
  guest.onmessage=e=>{const m=JSON.parse(e.data);if(m.type==='joined')gj=m;if(m.type==='lobby')gr=m}
  await sleep(20) // guest JOIN is queued on the already verified channel
  assert.equal(gj,undefined)
  host=createPairedSocket(hs,'create')
  host.onopen=()=>host.send(JSON.stringify({type:'create',info:{name:'Host',mode:'child'}}))
  host.onmessage=e=>{const m=JSON.parse(e.data);if(m.type==='joined')hj=m;if(m.type==='lobby')hr=m}
  await wait(()=>gj&&hj&&hr?.roster.length===2&&gr?.roster.length===2)
  assert.equal(gj.code,hj.code);assert.equal(hj.id,0);assert.equal(gj.id,1)
  assert.equal(rawHost.open,true);assert.equal(rawGuest.open,true)
  assert.deepEqual(gr.roster,hr.roster)
 }finally{guest.close();host?.close()}
})
test('unverified or wrong-room bridge cannot be accepted',async()=>{
 const [a]=channels()
 assert.throws(()=>createPairedSocket({hosting:false,room:'123456',guestLink:createVerifiedLink(a)},'join','000000'))
 assert.throws(()=>createPairedSocket({hosting:false,room:'123456'},'join','123456'))
 a.close()
})
test('bridge preserves the connection and queues messages only until game attaches',async()=>{
 const [a,b]=channels(),l=createVerifiedLink(a),r=createVerifiedLink(b),got=[]
 l.send('one');l.send('two');await sleep(10)
 r.onMessage(x=>got.push(x));assert.deepEqual(got,['one','two'])
 l.send('three');await wait(()=>got.length===3);assert.equal(got[2],'three')
 assert.equal(a.open,true);r.close();await wait(()=>!a.open);assert.equal(a.open,false)
})

test('later verified guest joins and leaves while original match lobby stays open',async()=>{
 const initial=channels(),second=channels()
 const h1=createVerifiedLink(initial[0]),g1=createVerifiedLink(initial[1]),h2=createVerifiedLink(second[0]),g2=createVerifiedLink(second[1])
 const session={hosting:true,room:'123456',subscribe(fn){this.callback=fn;fn(h1);return()=>{}}}
 const host=createPairedSocket(session,'create'),guest=createPairedSocket({hosting:false,room:'123456',guestLink:g1},'join','123456')
 let roster,other,third
 const handle=(s,type)=>{s.onopen=()=>s.send(JSON.stringify({type,code:'123456'}));s.onmessage=e=>{let m=JSON.parse(e.data);if(m.type==='lobby'&&s===host)roster=m.roster;if(m.type==='joined'&&s===third)other=m.id}}
 try{
  handle(host,'create');handle(guest,'join');await wait(()=>roster?.length===2)
  third=createPairedSocket({hosting:false,room:'123456',guestLink:g2},'join','123456')
  handle(third,'join');await sleep(10);session.callback(h2)
  await wait(()=>roster?.length===3&&other===2)
  third.send(JSON.stringify({type:'leave'}));third.close();await wait(()=>roster?.length===2)
  assert.equal(initial[0].open,true)
 }finally{third?.close();guest.close();host.close()}
})
