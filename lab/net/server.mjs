// TLS terminates at a trusted reverse proxy; its Upgrade route must preserve Origin.
// This entry point serves no static files, credentials or legacy endpoints.
import { createServer } from 'node:http'
import { attachRooms } from './rooms.mjs'

const server=createServer((req,res)=>{
  const ok=req.method==='GET' && req.url==='/health'
  res.writeHead(ok?200:404,{'Cache-Control':'no-store','Content-Type':'text/plain'})
  res.end(ok?'ok':'')
})
attachRooms(server,{standalone:true})
server.listen(Number(process.env.PORT || 3109),process.env.WK_HOST || '127.0.0.1',()=>{
  console.log('Wonder Kart /family listening on port',server.address().port)
})
