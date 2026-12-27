import { WebSocket, WebSocketServer } from 'ws'
import { family, memoryFamily } from './family.mjs'
import { createRooms, bucket } from './core.mjs'
import { raceRooms } from './grand-prix.mjs'
import { privateIPv4 } from './lan-address.mjs'

export function attachRooms(server,{legacy=false,standalone=false,lanHosts=null}={}) {
  const publicOrigin = lanHosts ? null : process.env.WK_ORIGIN
  if(lanHosts && (legacy || !standalone || !(lanHosts instanceof Set))) throw Error('LAN mode requires standalone host allowlist')
  if(!lanHosts && (publicOrigin || standalone)) {
    if(!publicOrigin || !/^(https:\/\/[^/]+|http:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?)$/.test(publicOrigin) ||
      new URL(publicOrigin).origin!==publicOrigin) throw Error('Set WK_ORIGIN to the exact HTTPS game origin, or HTTP loopback')
  }
  const rooms = createRooms(process.env.WK_PASS)
  const races = legacy ? memoryFamily() : raceRooms()
  const upgrades = bucket(96,8)
  const pass = process.env.WK_PASS
  const raceHub = new WebSocketServer({ noServer:true, maxPayload:legacy?24640:1536, perMessageDeflate:false })
  const hub = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false })
  server.on('upgrade', (req, socket, head) => {
    const localOrigin = (req.socket.encrypted ? 'https://' : 'http://') + req.headers.host
    const isRace = req.url === '/family'
    const loopback = !publicOrigin && /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(req.headers.host) &&
      ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(socket.remoteAddress)
    const lan = !!lanHosts?.has(req.headers.host) && privateIPv4(socket.remoteAddress)
    const denied = isRace ? (lanHosts ? !lan : legacy ? !loopback : !publicOrigin && !loopback) : standalone
    if ((!isRace && req.url !== '/room') || denied || !req.headers.host || req.headers.origin !== (publicOrigin || localOrigin)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    if (!upgrades() || hub.clients.size + raceHub.clients.size >= 64) return socket.destroy()
    if (isRace) return raceHub.handleUpgrade(req,socket,head,ws=>{
      if(legacy) family(ws,races,pass)
      else races.connect(ws)
      monitor(ws)
    })
    hub.handleUpgrade(req, socket, head, onConnect)
  })

  function onConnect(ws) {
    const session = rooms.connect({
      send(text) {
        if (ws.readyState !== WebSocket.OPEN) return
        if (ws.bufferedAmount > 8192) return ws.close(1008, 'rate')
        ws.send(text)
      },
      close: (code, reason) => ws.close(code, reason)
    })
    ws.on('message', (data, binary) => session.receive(binary ? null : data.toString()))
    ws.on('close', session.disconnect)
    monitor(ws)
  }

  function monitor(ws) {
    ws.alive = true
    ws.on('pong', () => { ws.alive = true })
    ws.on('error', () => ws.terminate())
  }

  const heartbeat = setInterval(() => {
    for (const ws of [...hub.clients,...raceHub.clients]) {
      if (!ws.alive) ws.terminate()
      else {
        ws.alive = false
        ws.ping()
      }
    }
  }, 15_000)
  heartbeat.unref()
  server.once('close', () => {
    clearInterval(heartbeat)
    hub.close()
    raceHub.close()
    races.dispose?.()
  })
}
