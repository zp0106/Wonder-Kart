import { WebSocket, WebSocketServer } from 'ws'
import { createRooms } from './core.mjs'

export function attachRooms(server) {
  const rooms = createRooms(process.env.WK_PASS)
  const hub = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false })
  const publicOrigin = process.env.WK_ORIGIN
  server.on('upgrade', (req, socket, head) => {
    const localOrigin = (req.socket.encrypted ? 'https://' : 'http://') + req.headers.host
    if (req.url !== '/room' || !req.headers.host || req.headers.origin !== (publicOrigin || localOrigin)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    if (hub.clients.size >= 64) return socket.destroy()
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
    ws.alive = true
    ws.on('pong', () => { ws.alive = true })
    ws.on('error', () => ws.terminate())
    ws.on('message', (data, binary) => session.receive(binary ? null : data.toString()))
    ws.on('close', session.disconnect)
  }

  const heartbeat = setInterval(() => {
    for (const ws of hub.clients) {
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
  })
}
