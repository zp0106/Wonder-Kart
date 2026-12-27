import assert from 'node:assert/strict'
import {test} from 'node:test'
import {EventEmitter} from 'node:events'
import {createBrowserSocket} from './web-transport.mjs'
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function wait(fn){for(let i=0;i<600;i++){if(fn())return;await sleep(5)}throw Error('connection timeout')}
function fakeNetwork({earlyIncomingOpen=false}={}){
 const peers=new Map
 class Conn extends EventEmitter{
  constructor(){super();this.open=false;this.dataChannel={bufferedAmount:0}}
  send(data){if(this.open)queueMicrotask(()=>{if(this.other.open)this.other.emit('data',structuredClone(data))})}
  close(){if(!this.open)return;this.open=this.other.open=false;queueMicrotask(()=>{this.emit('close');this.other.emit('close')})}
 }
 return class Peer extends EventEmitter{
  constructor(id){super();this.id=typeof id==='string'?id:crypto.randomUUID();this.links=[];this.open=false;this.disconnected=false;this.destroyed=false;queueMicrotask(()=>{if(peers.has(this.id))this.emit('error',{type:'unavailable-id'});else{peers.set(this.id,this);this.open=true;this.emit('open',this.id)}})}
  disconnect(){this.open=false;this.disconnected=true;peers.delete(this.id);this.emit('disconnected',this.id)}
  reconnect(){this.disconnected=false;peers.set(this.id,this);this.open=true;this.emit('open',this.id)}
  connect(id){const a=new Conn,b=new Conn;a.other=b;b.other=a;this.links.push(a);let remote=peers.get(id);queueMicrotask(()=>{if(!remote)return this.emit('error',{type:'peer-unavailable'});remote.links.push(b);if(earlyIncomingOpen){a.open=b.open=true;b.emit('open');remote.emit('connection',b)}else{remote.emit('connection',b);a.open=b.open=true;b.emit('open')}a.emit('open')});return a}
  destroy(){this.destroyed=true;this.open=false;if(peers.get(this.id)===this)peers.delete(this.id);for(const c of this.links)c.close()}
 }
}
test('host and two guest browsers share one room and receive identical race frames',async()=>{
 const Peer=fakeNetwork(),make=(type,number)=>createBrowserSocket(type,number,{loadPeer:async()=>Peer,roomCodeFactory:()=> '123456'})
 const clients=[]
 const client=(type,number)=>{
  const socket=make(type,number), c={socket,messages:[],version:0}
  c.send=m=>socket.send(JSON.stringify({version:c.version,...m}))
  socket.onopen=()=>c.send({type,code:number,info:{name:type==='create'?'手机':'平板',mode:'child'},settings:{track:'grass',kind:'pure',ai:1,difficulty:'mixed'}})
  socket.onmessage=e=>{const m=JSON.parse(e.data);c.messages.push(m);if(m.type==='joined')c.id=m.id;if(m.type==='lobby'){c.roster=m.roster;c.version=m.version}if(m.type==='race'){c.frame=m.frame;c.round=m.round;c.send({type:'drive',round:m.round,input:{drive:true},sent:Math.floor(performance.now())})}}
  socket.onclose=e=>c.reason=e.reason
  clients.push(c);return c
 }
 try{
  const host=client('create');await wait(()=>host.id===0)
  const g1=client('join','123456'),g2=client('join','123456');await wait(()=>g1.roster?.length===3&&g2.roster?.length===3&&host.roster?.length===3)
  assert.equal(host.roster.filter(x=>x.host).length,1)
  for(const c of clients)c.send({type:'profile',ready:true,info:{mode:'child',name:'车手'}})
  await wait(()=>host.roster.every(x=>x.ready));host.send({type:'start'})
  await wait(()=>clients.every(c=>c.frame?.cars.length===4))
  assert.ok(clients.every(c=>c.round===host.round))
  host.socket.close()
  await wait(()=>g1.reason==='host-ended'&&g2.reason==='host-ended')
 }finally{for(const c of clients)c.socket.close()}
})

test('guest waits for verified round trip before the game handshake', async()=>{
 const Peer=fakeNetwork(),base=Peer.prototype.connect
 const wire=[]
 Peer.prototype.connect=function(id,opts){
  const c=base.call(this,id,opts)
  const send=c.send.bind(c)
  c.send=data=>{wire.push(data);send(data)}
  return c
 }
 const host=createBrowserSocket('create',null,{loadPeer:async()=>Peer,roomCodeFactory:()=> '654321'})
 const guestMessages=[]
 let guest
 try{
  host.onopen=()=>host.send(JSON.stringify({type:'create',info:{name:'手机',mode:'child'}}))
  let hostJoined=false
  host.onmessage=e=>{if(JSON.parse(e.data).type==='joined')hostJoined=true}
  await wait(()=>hostJoined)
  guest=createBrowserSocket('join','654321',{loadPeer:async()=>Peer})
  guest.onopen=()=>guest.send(JSON.stringify({type:'join',code:'654321',info:{name:'电脑',mode:'child'}}))
  guest.onmessage=e=>guestMessages.push(JSON.parse(e.data))
  await wait(()=>guestMessages.some(m=>m.type==='joined'))
  assert.equal(wire[0]?.wk,'probe')
  assert.equal(wire[1]?.wk,'data')
  assert.equal(guest.phase,'connected')
  assert.ok(Number.isFinite(guest.rtt)&&guest.rtt>=0)
 }finally{guest?.close();host.close()}
})

test('incoming data channel that is already open still joins the room',async()=>{
 const Peer=fakeNetwork({earlyIncomingOpen:true})
 const host=createBrowserSocket('create',null,{loadPeer:async()=>Peer,roomCodeFactory:()=> '654322'})
 const guest=createBrowserSocket('join','654322',{loadPeer:async()=>Peer})
 let joined=false
 try{
  host.onopen=()=>host.send(JSON.stringify({type:'create',info:{name:'手机',mode:'child'}}))
  guest.onopen=()=>guest.send(JSON.stringify({type:'join',code:'654322',info:{name:'电脑',mode:'child'}}))
  guest.onmessage=e=>{if(JSON.parse(e.data).type==='joined')joined=true}
  await wait(()=>joined)
  assert.equal(guest.phase,'connected')
 }finally{guest.close();host.close()}
})

test('failed first guest connection automatically retries without changing room code',async()=>{
 const Peer=fakeNetwork(),nativeConnect=Peer.prototype.connect
 let tries=0
 Peer.prototype.connect=function(id,opts){
  if(++tries===1){
   const c=new EventEmitter
   c.open=false;c.close=()=>{};queueMicrotask(()=>c.emit('error',{type:'connection-failed'}));return c
  }
  return nativeConnect.call(this,id,opts)
 }
 const host=createBrowserSocket('create',null,{loadPeer:async()=>Peer,roomCodeFactory:()=> '654323'})
 let guest,joined=false
 try {
  let hostJoined=false;host.onopen=()=>host.send(JSON.stringify({type:'create'}))
  host.onmessage=e=>{if(JSON.parse(e.data).type==='joined')hostJoined=true}
  await wait(()=>hostJoined)
  guest=createBrowserSocket('join','654323',{loadPeer:async()=>Peer,retryDelay:5})
  guest.onopen=()=>guest.send(JSON.stringify({type:'join',code:'654323'}))
  guest.onmessage=e=>{if(JSON.parse(e.data).type==='joined')joined=true}
  await wait(()=>joined)
  assert.equal(tries,2)
 }finally{guest?.close();host.close()}
})

test('signaling disconnect recovers the same mobile host room',async()=>{
 const Base=fakeNetwork();let hostPeer
 class Peer extends Base{constructor(id,...args){super(id,...args);if(typeof id==='string')hostPeer=this}}
 let hostJoined=false,guestJoined=false,guest
 const host=createBrowserSocket('create',null,{loadPeer:async()=>Peer,roomCodeFactory:()=> '654324',retryDelay:5})
 try{
  host.onopen=()=>host.send(JSON.stringify({type:'create'}))
  host.onmessage=e=>{if(JSON.parse(e.data).type==='joined')hostJoined=true}
  await wait(()=>hostJoined);hostPeer.disconnect()
  await wait(()=>host.phase==='host-restored')
  guest=createBrowserSocket('join','654324',{loadPeer:async()=>Peer,retryDelay:5})
  guest.onopen=()=>guest.send(JSON.stringify({type:'join',code:'654324'}))
  guest.onmessage=e=>{if(JSON.parse(e.data).type==='joined')guestJoined=true}
  await wait(()=>guestJoined)
 }finally{guest?.close();host.close()}
})

test('silent signaling failure is reported distinctly from direct failure',async()=>{
 class Silent extends EventEmitter{destroy(){}}
 let reason
 const socket=createBrowserSocket('join','654325',{loadPeer:async()=>Silent,retryDelay:5,timeouts:{signal:20}})
 socket.onclose=e=>reason=e.reason
 try{await wait(()=>reason!==undefined);assert.equal(reason,'signal-failed');assert.equal(socket.phase,'failed')}
 finally{socket.close()}
})
test('open RTC channel without a pong cannot enter a game room',async()=>{
 const Base=fakeNetwork();class Peer extends Base{connect(id,opts){
  const c=super.connect(id,opts);const send=c.send.bind(c);c.send=msg=>{if(msg?.wk!=='probe')send(msg)};return c
 }}
 const host=createBrowserSocket('create',null,{loadPeer:async()=>Peer,roomCodeFactory:()=> '654326'})
 let hostJoined=false,guest,reason,opened=false
 try{
  host.onopen=()=>host.send(JSON.stringify({type:'create'}))
  host.onmessage=e=>{if(JSON.parse(e.data).type==='joined')hostJoined=true}
  await wait(()=>hostJoined)
  guest=createBrowserSocket('join','654326',{loadPeer:async()=>Peer,retryDelay:5,timeouts:{probe:30}})
  guest.onopen=()=>opened=true;guest.onclose=e=>reason=e.reason
  await wait(()=>reason!==undefined)
  assert.equal(reason,'probe-timeout');assert.equal(opened,false)
 }finally{guest?.close();host.close()}
})
