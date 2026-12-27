import { WebSocket, WebSocketServer } from 'ws'
import { family, memoryFamily } from './family.mjs'
import { createRooms } from './core.mjs'

export function attachRooms(server) {
  const rooms = createRooms(process.env.WK_PASS)
  const races = memoryFamily()
  const pass = process.env.WK_PASS
  const raceHub = new WebSocketServer({ noServer:true, maxPayload:24640, perMessageDeflate:false })
  const hub = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false })
  const publicOrigin = process.env.WK_ORIGIN
  server.on('upgrade', (req, socket, head) => {
    const localOrigin = (req.socket.encrypted ? 'https://' : 'http://') + req.headers.host
    const isRace = req.url === '/family'
    const loopback = !publicOrigin && /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(req.headers.host) &&
      ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(socket.remoteAddress)
    const denied = isRace && !(pass?.trim().length >= 12 || (!pass && loopback))
    if ((!isRace && req.url !== '/room') || denied || !req.headers.host || req.headers.origin !== (publicOrigin || localOrigin)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    if (hub.clients.size + raceHub.clients.size >= 64) return socket.destroy()
    if (isRace) return raceHub.handleUpgrade(req,socket,head,ws=>{
      family(ws,races,pass)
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
  })
}
