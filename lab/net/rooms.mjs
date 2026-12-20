import { randomBytes } from 'node:crypto'
import { WebSocket, WebSocketServer } from 'ws'

function send(socket, message) {
  if (socket.readyState !== WebSocket.OPEN) return
  if (socket.bufferedAmount > 8192) return socket.close(1008)
  socket.send(JSON.stringify(message))
}

function sendCount(peers) {
  for (const peer of peers) send(peer, { type: 'count', count: peers.size })
}

// An in-memory, two-party transport probe. Never forward raw client data.
export function attachRooms(server) {
  const rooms = new Map()
  const hub = new WebSocketServer({ noServer: true, maxPayload: 128, perMessageDeflate: false })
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
    let key, peers
    let tokens = 60
    let last = performance.now()
    const deny = () => ws.close(1008)
    const deadline = setTimeout(deny, 10_000)
    ws.on('error', () => ws.terminate())
    ws.alive = true
    ws.on('pong', () => { ws.alive = true })

    ws.on('message', (data, binary) => {
      const now = performance.now()
      tokens = Math.min(60, tokens + (now - last) * 0.06) - 1
      last = now
      if (binary || tokens < 0 || ws.readyState !== WebSocket.OPEN) return deny()
      let msg
      try { msg = JSON.parse(data.toString()) } catch { return deny() }
      if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return deny()
      const fields = Object.keys(msg).length
      if (!peers) {
        if (msg.type === 'create' && fields === 1) {
          key = randomBytes(16).toString('base64url')
          rooms.set(key, new Set())
        } else if (msg.type === 'join' && fields === 2 && rooms.get(msg.key)?.size === 1) {
          key = msg.key
        } else return deny()
        clearTimeout(deadline)
        peers = rooms.get(key)
        peers.add(ws)
        send(ws, { type: 'joined', key })
        sendCount(peers)
        return
      }
      const { type, seq } = msg
      if (fields !== 2 || !['ping', 'pong'].includes(type) ||
          !Number.isInteger(seq) || seq < 0 || seq > 2147483647) return deny()
      for (const peer of peers) if (peer !== ws) send(peer, { type, seq })
    })

    ws.on('close', () => {
      clearTimeout(deadline)
      if (!peers) return
      peers.delete(ws)
      if (peers.size) sendCount(peers)
      else rooms.delete(key)
    })
  }

  const heartbeat = setInterval(() => {
    for (const ws of hub.clients) {
      if (!ws.alive) ws.terminate()
      else {
        ws.alive = false
        ws.ping()
      }
    }
  }, 30_000)
  heartbeat.unref()
  server.once('close', () => {
    clearInterval(heartbeat)
    for (const ws of hub.clients) ws.terminate()
    hub.close()
  })
}
