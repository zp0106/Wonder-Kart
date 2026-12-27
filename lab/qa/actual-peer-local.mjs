// Test-only local signaling relay; real PeerJS and RTC data channels. No relay data is simulated.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {WebSocketServer} from 'ws'
import {randomUUID} from 'node:crypto'
import path from 'node:path'
const base=path.resolve('dist'), peers=new Map, delayed=new Map()
const server=createServer(async(req,res)=>{
 try{
  const n=new URL(req.url,'http://localhost').pathname
  if(n.endsWith('/id')){res.writeHead(200,{'Content-Type':'text/plain'});res.end(randomUUID());return}
  const filename=path.resolve(base,'.'+(n==='/'?'/index.html':n))
  if(!filename.startsWith(base+'/'))throw Error()
  let data=await readFile(filename)
  if(filename.endsWith('.js')&&data.includes(Buffer.from('0.peerjs.com'))&&data.includes(Buffer.from('wonder-kart-family-v064-'))){
   data=Buffer.from(data.toString().replace('host:"0.peerjs.com",port:443,path:"/",secure:!0','host:"127.0.0.1",port:'+server.address().port+',path:"/",secure:!1').replace('iceServers:[{urls:"stun:stun.cloudflare.com:3478"}]','iceServers:[]'))
  }
  res.writeHead(200,{'Content-Type':filename.endsWith('.js')?'text/javascript':filename.endsWith('.css')?'text/css':filename.endsWith('.mp3')?'audio/mpeg':'text/html'});res.end(data)
 }catch{res.writeHead(404);res.end()}
})
function send(ws,data){if(ws?.readyState===1)ws.send(JSON.stringify(data))}
const wss=new WebSocketServer({server})
wss.on('connection',(ws,req)=>{
 const u=new URL(req.url,'http://localhost'), id=u.searchParams.get('id')
 if(!id){ws.close();return}
 if(peers.has(id)){send(ws,{type:'ID-TAKEN',payload:{msg:'taken'}});ws.close();return}
 peers.set(id,ws);send(ws,{type:'OPEN'});console.error('registered',id)
 for(const m of delayed.get(id)||[])send(ws,m);delayed.delete(id)
 ws.on('message',raw=>{const m=JSON.parse(raw);if(m.type==='HEARTBEAT')return;console.error(m.type,id,'to',m.dst);const message={...m,src:id};if(peers.has(m.dst))send(peers.get(m.dst),message);else if(m.dst){const d=delayed.get(m.dst)||[];d.push(message);delayed.set(m.dst,d)}})
 ws.on('close',()=>{if(peers.get(id)===ws)peers.delete(id)})
})
server.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port+'/'))
