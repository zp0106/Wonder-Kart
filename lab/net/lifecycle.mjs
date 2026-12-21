// Additional real-time checks of the transport-independent state machine.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { createRooms } from './core.mjs'

function client(rooms) {
  const messages = []
  const session = rooms.connect({
    send: text => messages.push(JSON.parse(text)),
    close: (code, reason) => messages.push({ type: 'closed', code, reason })
  })
  return {
    write: msg => session.receive(JSON.stringify(msg)),
    disconnect: session.disconnect,
    next: () => messages.shift(),
    checkClosed: reason => assert.deepEqual(messages.shift(), { type: 'closed', code: 1008, reason })
  }
}

console.log(new Date().toISOString(), process.version)
for (const weak of [undefined, '', '12345678901', ' '.repeat(12)]) {
  client(createRooms(weak)).checkClosed('disabled')
}
console.log('PASS unset, empty, too short and whitespace-only passwords disable rooms')

const pass = crypto.randomUUID()
const rooms = createRooms(pass)
const idle = client(rooms)
const first = client(rooms)
first.write({ type: 'create', name: 'A', pass })
const { id, code, token } = first.next()
assert.equal(first.next().type, 'members')
const next = client(rooms)
next.write({ type: 'resume', code, token })
first.checkClosed('replaced')
first.disconnect()
const joined = next.next()
assert.ok(joined.type === 'joined' && joined.id === id && joined.token !== token)
assert.equal(next.next().members[0].online, true)
next.write({ type: 'echo', seq: 42 })
assert.deepEqual(next.next(), { type: 'echo', seq: 42 })
console.log('PASS token takeover and stale close cannot remove current session')

const start = performance.now()
next.disconnect()
await sleep(20500)
idle.checkClosed('invalid')
const expired = client(rooms)
expired.write({ type: 'resume', code, token: joined.token })
expired.checkClosed('expired')
const visitor = client(rooms)
visitor.write({ type: 'join', code, pass, name: 'B' })
visitor.checkClosed('room')
console.log('PASS handshake timeout and expired reservation, elapsed ms', Math.round(performance.now()-start))
