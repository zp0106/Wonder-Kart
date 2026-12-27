import assert from 'node:assert/strict'
import {test} from 'node:test'
import {EventEmitter} from 'node:events'
import {createBrowserSocket} from './web-transport.mjs'
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function wait(fn){for(let i=0;i<600;i++){if(fn())return;await sleep(5)}throw Error('connection timeout')}
function fakeNetwork(){
 const peers=new Map
 class Conn extends EventEmitter{
  constructor(){super();this.open=false;this.dataChannel={bufferedAmount:0}}
  send(data){if(this.open)queueMicrotask(()=>{if(this.other.open)this.other.emit('data',structuredClone(data))})}
  close(){if(!this.open)return;this.open=this.other.open=false;queueMicrotask(()=>{this.emit('close');this.other.emit('close')})}
 }
 return class Peer extends EventEmitter{
  constructor(id){super();this.id=typeof id==='string'?id:crypto.randomUUID();this.links=[];queueMicrotask(()=>{if(peers.has(this.id))this.emit('error',{type:'unavailable-id'});else{peers.set(this.id,this);this.emit('open',this.id)}})}
  connect(id){const a=new Conn,b=new Conn;a.other=b;b.other=a;this.links.push(a);let remote=peers.get(id);queueMicrotask(()=>{if(!remote)return this.emit('error',{type:'peer-unavailable'});remote.links.push(b);remote.emit('connection',b);a.open=b.open=true;b.emit('open');a.emit('open')});return a}
  destroy(){if(peers.get(this.id)===this)peers.delete(this.id);for(const c of this.links)c.close()}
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
