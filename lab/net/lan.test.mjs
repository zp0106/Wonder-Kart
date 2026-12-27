import assert from 'node:assert/strict'
import {test} from 'node:test'
import {once} from 'node:events'
import {WebSocket} from 'ws'
import {privateIPv4, resolveFamilyEndpoint, lanJoinIntent} from './lan-address.mjs'
import {startLanHost} from './lan-host.mjs'
test('LAN-only client URLs and automatic invite actions',()=>{
  assert.equal(privateIPv4('192.168.31.86'),true)
  assert.equal(privateIPv4('::ffff:10.1.2.3'),true)
  assert.equal(privateIPv4('8.8.8.8'),false)
  assert.equal(privateIPv4('172.32.0.1'),false)
  assert.equal(resolveFamilyEndpoint('',new URL('http://192.168.1.2:8799/'),true),'ws://192.168.1.2:8799/family')
  assert.equal(resolveFamilyEndpoint('',new URL('http://192.168.1.2:8799/'),false),null)
  assert.equal(resolveFamilyEndpoint('',new URL('https://zp0106.github.io/Wonder-Kart/'),true),null)
  assert.equal(resolveFamilyEndpoint('',new URL('http://127.0.0.1:3000/'),false),'ws://127.0.0.1:3000/family')
  assert.deepEqual(lanJoinIntent(new URL('http://127.0.0.1:8799/?lanhost=1'),true),{type:'create'})
  assert.deepEqual(lanJoinIntent(new URL('http://192.168.1.2:8799/?join=123456'),true),{type:'join',code:'123456'})
  assert.equal(lanJoinIntent(new URL('https://zp0106.github.io/Wonder-Kart/?join=123456'),false),null)
  assert.equal(lanJoinIntent(new URL('http://192.168.1.2:8799/?join=abc'),true),null)
})
test('local serving uses exact origin, QR and actual authoritative room service',async t=>{
 const host=await startLanHost({port:0,bind:'127.0.0.1',interfaces:()=>({'Wi-Fi':[{family:'IPv4',internal:false,address:'192.168.1.2'}]})})
 const clients=[];t.after(async()=>{for(const ws of clients)ws.terminate();await host.close()})
 const url=host.localUrl,origin=new URL(url).origin,port=new URL(url).port
 const html=await (await fetch(url)).text();assert.match(html,/name="wk-lan" content="1"/)
 const rows=await (await fetch(url+'lan/addresses')).json();assert.equal(rows[0].url,'http://192.168.1.2:'+port+'/')
 const qr=await fetch(url+'lan/qr?address='+encodeURIComponent(rows[0].url)+'&room=123456');assert.equal(qr.status,200);assert.equal(qr.headers.get('content-type'),'image/gif')
 assert.equal((await fetch(url+'lan/qr?address='+encodeURIComponent('http://8.8.8.8/')+'&room=123456')).status,400)
 const path='ws://127.0.0.1:'+port
 async function join(message,source=origin,target='/family') {
   const ws=new WebSocket(path+target,{origin:source});clients.push(ws);await once(ws,'open')
   ws.send(JSON.stringify(message));return {ws,message:JSON.parse((await once(ws,'message'))[0].toString())}
 }
 await assert.rejects(()=>join({type:'create'},'https://example.invalid'),/403/)
 await assert.rejects(()=>join({type:'create'},origin,'/room'),/403/)
 const a=await join({type:'create',info:{name:'电脑',mode:'child'},settings:{track:'grass',kind:'pure',ai:0,difficulty:'mixed'}})
 assert.equal(a.message.type,'joined');assert.match(a.message.code,/^\d{6}$/)
 const b=await join({type:'join',code:a.message.code,info:{name:'手机',mode:'child'}})
 assert.equal(b.message.type,'joined');assert.equal(b.message.code,a.message.code)
})
