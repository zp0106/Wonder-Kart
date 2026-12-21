// Sites isolates have no shared socket map. Use two fixed, leased slots in one
// row for this limited experiment. All writes require the current lease digest.
import { validName, validCode, freshToken, newCode, bucket, validateMessage } from '../net/core.mjs'

const encode = new TextEncoder()
async function digest(raw) {
  const hash = await crypto.subtle.digest('SHA-256', encode.encode(raw))
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('')
}
const allowJoin = bucket(30,1)
const seats = ['a','b']
const live = (value, now) => {
  const m = value && JSON.parse(value)
  return m && m.until > now ? m : null
}

export function relay(ws, db, pass) {
  let code, me, col, other, closed = false, joining = false, timer
  let lastRoster, lastHash, seen = 0, index = 0, dirty = false, committed = 0
  const permitted = bucket(60,60)
  const send = msg => { if (!closed && ws.readyState === 1) ws.send(msg) }
  const query = (sql, ...args) => db.prepare(sql).bind(...args).first()
  const deadline = setTimeout(() => end('invalid'), 10000)

  function end(why) {
    if (closed) return
    closed = true
    clearTimeout(timer)
    clearTimeout(deadline)
    if (ws.readyState === 1) ws.close(why === 'leave' ? 1000 : 1008, why)
  }

  async function enter(msg) {
    if (!allowJoin()) return end('rate')
    const resume = msg.type === 'resume'
    if (!resume && msg.pass !== pass) return end('auth')
    const fields = Object.keys(msg).length
    if (fields !== (msg.type === 'join' ? 4 : 3)) return end('invalid')
    if (!resume && !validName(msg.name)) return end('invalid')
    if (resume && (typeof msg.token !== 'string' || msg.token.length !== 48)) return end('expired')
    const now = Date.now()
    const token = freshToken()
    const slot = { h:await digest(token), name:msg.name, until:now+20000, events:[] }
    if (msg.type === 'create') {
      await db.prepare('DELETE FROM wk_rooms WHERE touched < ?').bind(now-30000).run()
      code = newCode(new Set())
      col = 'a'
      const inserted = await query('INSERT OR IGNORE INTO wk_rooms(code,a,touched) SELECT ?,?,? WHERE (SELECT count(*) FROM wk_rooms)<32 RETURNING code',
        code, JSON.stringify(slot), now)
      if (!inserted) return end('rate')
    } else {
      if (!validCode(msg.code) || (!resume && msg.type !== 'join')) return end('invalid')
      code = msg.code
      const row = await query('SELECT a,b FROM wk_rooms WHERE code=?', code)
      if (!row) return end(resume ? 'expired' : 'room')
      const key = resume && await digest(msg.token)
      col = seats.find(k => resume ? live(row[k],now)?.h === key : !live(row[k],now))
      if (!col) return end(resume ? 'expired' : 'room')
      const opposite = col === 'a' ? 'b' : 'a'
      if (resume) slot.name = live(row[col],now).name
      else if (!live(row[opposite],now)) return end('room')
      const oldHash = row[col] ? JSON.parse(row[col]).h : null
      const updated = await query('UPDATE wk_rooms SET '+col+'=?,touched=? WHERE code=? AND json_extract('+col+",'$.h') IS ? RETURNING "+opposite+" AS peer",
        JSON.stringify(slot), now, code, oldHash)
      if (!updated) return end('room')
      // Only forward new events to this occupant. A previous pair's messages
      // can still be in the other seat's bounded queue when joining/resuming.
      const prior = live(updated.peer, now)
      lastHash = prior?.h
      seen = prior?.events.at(-1)?.[0] ?? 0
    }
    me = slot
    other = col === 'a' ? 'b' : 'a'
    committed = now
    clearTimeout(deadline)
    send(JSON.stringify({ type:'joined', code, token, id:col === 'a' ? 1 : 2 }))
    await flush()
  }

  function update(raw) {
    const peer = live(raw, Date.now())
    const id = col === 'a' ? 1 : 2
    const online = peer && !peer.offline && peer.until > Date.now() + 12000
    const members = [{ id, name:me.name, online:true }]
    if (peer) members.push({ id:3-id, name:peer.name, online:!!online })
    const roster = JSON.stringify({ type:'members', members })
    if (roster !== lastRoster) { send(roster); lastRoster = roster }
    if (peer && online) {
      if (peer.h !== lastHash) { seen = 0; lastHash = peer.h }
      for (const [n, payload] of peer.events) {
        if (n > seen) { send(payload); seen = n }
      }
    }
    return online
  }

  // At most one DB operation outstanding per socket. Sequence numbers let
  // the receiver discard repeats from the bounded sliding window.
  async function flush() {
    if (closed) return
    const now = Date.now()
    let row
    if (dirty || now - committed > 3000) {
      dirty = false
      committed = now
      me.until = now + 20000
      row = await writeLease(JSON.stringify(me))
    } else {
      row = await query('SELECT '+other+' AS peer FROM wk_rooms WHERE code=? AND json_extract('+col+",'$.h')=?", code, me.h)
    }
    if (!row) return end('replaced')
    const paired = update(row.peer)
    if (!closed) timer = setTimeout(() => flush().catch(() => end('service')), paired ? 100 : 750)
  }

  function writeLease(value) {
    return query('UPDATE wk_rooms SET '+col+'=?,touched=? WHERE code=? AND json_extract('+col+",'$.h')=? RETURNING "+other+' AS peer',
      value, Date.now(), code, me.h)
  }

  ws.addEventListener('message', async event => {
    if (closed) return
    if (!permitted()) return end('rate')
    if (typeof event.data !== 'string' || encode.encode(event.data).length > 1024) return end('invalid')
    let msg
    try { msg = JSON.parse(event.data) } catch { return end('invalid') }
    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return end('invalid')
    try {
      if (!me) {
        if (joining) return end('invalid')
        joining = true
        return await enter(msg)
      }
      if (msg.type === 'leave' && Object.keys(msg).length === 1) {
        clearTimeout(timer)
        await writeLease(null)
        return end('leave')
      }
      const payload = validateMessage(msg)
      if (!payload) return end('invalid')
      if (msg.type === 'echo') return send(payload)
      me.events.push([++index,payload])
      if (me.events.length > 24) me.events.shift()
      dirty = true
    } catch { end('service') }
  })
  async function gone() {
    if (closed) return
    end('disconnect')
    if (me) {
      me.offline = true
      me.until = Date.now() + 20000
      me.events = []
      try { await writeLease(JSON.stringify(me)) } catch { /* lease expires */ }
    }
  }
  ws.addEventListener('close', gone)
  ws.addEventListener('error', gone)
}
