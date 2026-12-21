// One in-memory instance per household. Uses only Web APIs, never logs frames.
const MAX_PEERS = 64
const MAX_ROOMS = 32
const validName = value => typeof value === 'string' && /^[\p{L}\p{N}_-]{1,12}$/u.test(value)
const validCode = value => typeof value === 'string' && /^[0-9]{6}$/.test(value)
const bounded = (n, limit) => Number.isFinite(n) && Math.abs(n) <= limit
const freshToken = () => Array.from(crypto.getRandomValues(new Uint8Array(24)),
  byte => byte.toString(16).padStart(2, '0')).join('')

function newCode(rooms) {
  for (;;) {
    const n = crypto.getRandomValues(new Uint32Array(1))[0]
    if (n >= 4294000000) continue // avoid modulo bias
    const code = String(n % 1000000).padStart(6, '0')
    if (!rooms.has(code)) return code
  }
}

function bucket(capacity, perSecond) {
  let remaining = capacity
  let last = performance.now()
  return () => {
    const now = performance.now()
    remaining = Math.min(capacity, remaining + (now - last) * perSecond / 1000)
    last = now
    if (remaining < 1) return false
    remaining--
    return true
  }
}

function publish(room) {
  const members = Array.from(room.values(), m => ({ id: m.id, name: m.name, online: !!m.peer }))
  const message = JSON.stringify({ type: 'members', members })
  for (const m of room.values()) m.peer?.send(message)
}

export function createRooms(pass) {
  const enabled = typeof pass === 'string' && [...pass.trim()].length >= 12
  const rooms = new Map()
  const allowAttempt = bucket(30, 1)
  let active = 0

  // peer.send accepts text. Always call disconnect on transport close or error.
  function connect(peer) {
    let code, room, member
    let done = false
    const allowMessage = bucket(60, 60)
    const deadline = setTimeout(() => close('invalid'), 10000)
    active++

    function remove() {
      clearTimeout(member.timer)
      room.delete(member.id)
      if (room.size) publish(room)
      else rooms.delete(code)
    }

    function disconnect(reserve = true) {
      if (done) return
      done = true
      clearTimeout(deadline)
      active--
      if (!member || member.peer !== peer) return
      member.peer = null
      if (reserve) {
        member.timer = setTimeout(remove, 20000)
        publish(room)
      } else remove()
    }

    function close(reason) {
      disconnect(false)
      peer.close(reason === 'leave' ? 1000 : 1008, reason)
    }

    function enter(msg, fields) {
      if (!allowAttempt()) return close('rate')
      if (msg.type === 'resume') {
        if (fields !== 3 || !validCode(msg.code) || typeof msg.token !== 'string') return close('invalid')
        code = msg.code
        room = rooms.get(code)
        member = room && [...room.values()].find(m => m.token === msg.token)
        if (!member) return close('expired')
        clearTimeout(member.timer)
        const previous = member.peer
        member.peer = peer
        previous?.close(1008, 'replaced')
      } else {
        if (msg.pass !== pass) return close('auth')
        if (!validName(msg.name)) return close('invalid')
        if (msg.type === 'create' && fields === 3) {
          if (rooms.size >= MAX_ROOMS) return close('rate')
          code = newCode(rooms)
          room = new Map()
          rooms.set(code, room)
        } else if (msg.type === 'join' && fields === 4 && validCode(msg.code)) {
          code = msg.code
          room = rooms.get(code)
          if (!room || room.size >= 2) return close('room')
        } else return close('invalid')
        member = { id: room.has(1) ? 2 : 1, name: msg.name, peer }
        room.set(member.id, member)
      }
      clearTimeout(deadline)
      member.token = freshToken()
      peer.send(JSON.stringify({ type: 'joined', code, id: member.id, token: member.token }))
      publish(room)
    }

    function receive(text) {
      if (done) return
      if (!allowMessage()) return close('rate')
      if (typeof text !== 'string' || new TextEncoder().encode(text).length > 1024) return close('invalid')
      let msg
      try { msg = JSON.parse(text) } catch { return close('invalid') }
      if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return close('invalid')
      const fields = Object.keys(msg).length
      if (!member) return enter(msg, fields)
      if (member.peer !== peer) return close('replaced')
      const { type } = msg
      if (type === 'leave' && fields === 1) return close('leave')
      const payload = validateMessage(msg)
      if (!payload) return close('invalid')
      if (type === 'echo') return peer.send(payload)
      room.get(3 - member.id)?.peer?.send(payload)
    }

    if (!enabled || active > MAX_PEERS) close(enabled ? 'rate' : 'disabled')
    return { receive, disconnect: () => disconnect() }
  }
  return { connect }
}

export { validName, validCode, freshToken, newCode, bucket }
export function validateMessage(msg) {
  const { type, seq, x, z, yaw, speed } = msg
  const fields = Object.keys(msg).length
  if (type === 'state' && fields === 5 && bounded(x, 1e5) && bounded(z, 1e5) &&
      bounded(yaw, 1e5) && bounded(speed, 1e3)) return JSON.stringify({ type, x, z, yaw, speed })
  if (['ping','pong','echo'].includes(type) && fields === 2 &&
      Number.isInteger(seq) && seq >= 0 && seq <= 2147483647) return JSON.stringify({ type, seq })
  return null
}
