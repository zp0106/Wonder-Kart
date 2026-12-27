// QA only. Simulates PeerJS events over loopback to test the actual game UI and authority.
// Not a WebRTC performance or real-network test; never included in the release.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {WebSocketServer} from 'ws'
import path from 'node:path'
const base=path.resolve('dist'), peers=new Map
const server=createServer(async(req,res)=>{
 try{
  const n=new URL(req.url,'http://localhost').pathname
  const filename=path.resolve(base,'.'+(n==='/'?'/index.html':n))
  if(!filename.startsWith(base+'/'))throw Error()
  const data=await readFile(filename)
  res.writeHead(200,{'Content-Type':filename.endsWith('.js')?'text/javascript':filename.endsWith('.css')?'text/css':filename.endsWith('.mp3')?'audio/mpeg':'text/html'});res.end(data)
 }catch{res.writeHead(404);res.end()}
})
const wss=new WebSocketServer({server,path:'/qa-peer'})
function send(ws,data){if(ws?.readyState===1)ws.send(JSON.stringify(data))}
wss.on('connection',ws=>{
 let id
 ws.on('message',raw=>{
  const m=JSON.parse(raw)
  if(m.op==='register'){if(peers.has(m.id)){send(ws,{op:'error',type:'unavailable-id'});return}id=m.id;peers.set(id,ws);send(ws,{op:'registered',id});return}
  if(!id)return
  const dest=peers.get(m.to)
  if(m.op==='connect'&&!dest){send(ws,{op:'error',type:'peer-unavailable'});return}
  if(dest)send(dest,{...m,from:id})
 })
 ws.on('close',()=>{if(peers.get(id)===ws)peers.delete(id);for(const p of peers.values())send(p,{op:'peer-close',from:id})})
})
server.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port+'/'))
