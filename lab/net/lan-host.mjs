// Same-origin HTTP + existing authoritative WebSocket room server. LAN only;
// no cloud dependency, proxy, port forwarding, identity store or VPN needed.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { networkInterfaces } from 'node:os'
import { resolve,join } from 'node:path'
import { once } from 'node:events'
import { attachRooms } from './rooms.mjs'
import { privateIPv4 } from './lan-address.mjs'
import qrcode from '../vendor/qrcode.cjs'

const types=new Map([['index.html','text/html; charset=utf-8'],['app.js','text/javascript; charset=utf-8'],['style.css','text/css; charset=utf-8'],['NOTICES.txt','text/plain; charset=utf-8']])
export async function startLanHost({port=8799,bind='0.0.0.0',dist=resolve('dist'),interfaces=networkInterfaces}={}) {
  const hosts=new Set(),sockets=new Set()
  let rows=[]
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    if(!hosts.has(req.headers.host)||!privateIPv4(req.socket.remoteAddress))return res.writeHead(403).end('Local network only')
    if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end()
    try {
      const u=new URL(req.url,'http://localhost')
      if(u.pathname==='/lan/addresses') {
        res.setHeader('Content-Type','application/json; charset=utf-8')
        return res.end(JSON.stringify(rows))
      }
      if(u.pathname==='/lan/qr') {
        const address=u.searchParams.get('address'),code=u.searchParams.get('room')
        if(!rows.some(row=>row.url===address)||!/^\d{6}$/.test(code||''))return res.writeHead(400).end('Invalid local invite')
        const invite=new URL(address);invite.searchParams.set('join',code)
        const qr=qrcode(0,'M');qr.addData(invite.href);qr.make()
        const b=Buffer.from(qr.createDataURL(5,12).split(',')[1],'base64')
        return res.writeHead(200,{'Content-Type':'image/gif','Content-Length':b.length}).end(b)
      }
      const file=u.pathname==='/'?'index.html':u.pathname.slice(1)
      const type=types.get(file)||(/^wk-[A-Z0-9]{8}\.(js|mp3)$/.test(file)?(file.endsWith('.mp3')?'audio/mpeg':'text/javascript; charset=utf-8'):null)
      if(!type)return res.writeHead(404).end()
      let data=await readFile(join(dist,file))
      if(file==='index.html'){
        const raw=data.toString('utf8')
        if(!raw.includes('name="wk-lan" content=""'))throw Error('Invalid LAN build')
        data=Buffer.from(raw.replace('name="wk-lan" content=""','name="wk-lan" content="1"'))
      }
      res.writeHead(200,{'Content-Type':type,'Content-Length':data.length}).end(req.method==='HEAD'?undefined:data)
    }catch{res.writeHead(503).end('文件未就绪，请确认听从解压说明，重新启动房主。')}
  })
  server.requestTimeout=7000
  server.headersTimeout=7000
  server.on('connection',socket=>{sockets.add(socket);socket.on('close',()=>sockets.delete(socket))})
  attachRooms(server,{standalone:true,lanHosts:hosts})
  server.listen(port,bind)
  await once(server,'listening')
  const actual=server.address().port
  hosts.add('127.0.0.1:'+actual);hosts.add('localhost:'+actual)
  try{
    const seen=new Set()
    for(const [name,ips] of Object.entries(interfaces()))for(const ip of ips||[]){
      if(ip.family!=='IPv4'||ip.internal||!privateIPv4(ip.address)||seen.has(ip.address))continue
      seen.add(ip.address);const host=ip.address+':'+actual;hosts.add(host);rows.push({name,url:'http://'+host+'/'})
    }
    rows.sort((a,b)=>Number(/VPN|TAP|TUN|Virtual|vEthernet|VMware/i.test(a.name))-Number(/VPN|TAP|TUN|Virtual|vEthernet|VMware/i.test(b.name)))
  }catch{} // Sandbox may prohibit network adapter enumeration; no fake QR.
  return {server,rows,localUrl:'http://127.0.0.1:'+actual+'/',close(){return new Promise(ok=>{server.close(ok);for(const s of sockets)s.destroy()})}}
}
