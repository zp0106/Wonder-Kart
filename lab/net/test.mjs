import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { createServer as httpsServer } from 'node:https'
import { readFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { attachRooms } from './rooms.mjs'

// This isolated loopback server never uses production credentials.
delete process.env.WK_ORIGIN
const pass = process.env.WK_PASS = crypto.randomUUID()
const tls = process.argv.includes('--tls')
const soak = process.argv.includes('--soak')
const cert = tls && readFileSync(process.env.TEST_CERT)
const options = tls ? { ca: cert } : {}
const server = tls ? httpsServer({ cert, key: readFileSync(process.env.TEST_KEY) }) : createServer()
attachRooms(server)
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const host = '127.0.0.1:' + server.address().port
const url = (tls ? 'wss://' : 'ws://') + host + '/room'
const origin = (tls ? 'https://' : 'http://') + host
const sockets = new Set()
const create = { type: 'create', pass, name: '测试_A' }

async function waitFor(predicate) {
  const end = performance.now() + 3000
  while (!predicate()) {
    assert.ok(performance.now() < end, 'Timed out waiting for transport')
    await sleep(5)
  }
}

async function open() {
  const ws = new WebSocket(url, { ...options, origin })
  sockets.add(ws)
  ws.once('close', () => sockets.delete(ws))
  await once(ws, 'open')
  return ws
}

async function participant(request) {
  const ws = await open()
  const send = msg => ws.send(JSON.stringify(msg))
  const sent = new Map()
  const rtt = []
  const client = {
    ws, send, rtt, members: [], received: [], states: [], echoes: [],
    ping(seq) {
      sent.set(seq, performance.now())
      send({ type: 'ping', seq })
      send({ type: 'state', x: seq, z: -12, yaw: 0.125, speed: 2 })
    }
  }
  ws.on('message', data => {
    const msg = JSON.parse(data)
    if (msg.type === 'joined') {
      client.code = msg.code
      client.id = msg.id
      client.token = msg.token
    } else if (msg.type === 'members') client.members = msg.members
    else if (msg.type === 'echo') client.echoes.push(msg.seq)
    else if (msg.type === 'state') {
      assert.deepEqual(msg, { type: 'state', x: msg.x, z: -12, yaw: 0.125, speed: 2 })
      client.states.push(msg.x)
    } else if (msg.type === 'ping') {
      client.received.push(msg.seq)
      send({ type: 'pong', seq: msg.seq })
    } else {
      assert.equal(msg.type, 'pong')
      assert.ok(sent.has(msg.seq))
      rtt.push(performance.now() - sent.get(msg.seq))
      sent.delete(msg.seq)
    }
  })
  send(request)
  await waitFor(() => client.code && client.members.length)
  assert.ok(/^\d{6}$/.test(client.code) && /^[0-9a-f]{48}$/.test(client.token))
  if (request.code) assert.ok(request.code === client.code)
  return client
}

async function closed(ws, code, reason) {
  const [actual, text] = await once(ws, 'close', { signal: AbortSignal.timeout(3000) })
  assert.equal(actual, code)
  assert.equal(text.toString(), reason)
}
async function reject(msg, reason = 'invalid') {
  const ws = await open()
  ws.send(typeof msg === 'string' || Buffer.isBuffer(msg) ? msg : JSON.stringify(msg))
  await closed(ws, 1008, reason)
}

function summarize(direction, samples) {
  samples.sort((a,b) => a-b)
  const q = p => samples[Math.ceil(samples.length * p) - 1].toFixed(3)
  console.log(direction, 'responses', samples.length, 'RTT ms p50', q(.5), 'p95', q(.95), 'max', q(1))
}

try {
  console.log(new Date().toISOString(), process.version, process.platform, tls ? 'IPv4 loopback WSS, test CA' : 'IPv4 loopback, no TLS')
  const bad = new WebSocket(url, { ...options, origin: 'https://invalid.example' })
  await assert.rejects(once(bad, 'open'), /403/)
  await reject('not-json')
  await reject(Buffer.from(JSON.stringify(create)))
  await reject({ ...create, extra: 1 })
  await reject({ ...create, name: 'bad<script>' })
  await reject({ ...create, pass: 'wrong' }, 'auth')
  await reject({ ...create, type: 'join', code: '999999' }, 'room')
  console.log('PASS cross-origin, binary, malformed input, extra field, name, bad pass and missing room rejected')

  const a = await participant(create)
  a.send({ type: 'echo', seq: 7 })
  await waitFor(() => a.echoes[0] === 7)
  const join = { type: 'join', pass, name: 'Blue-2', code: a.code }
  const b = await participant(join)
  const other = await participant(create)
  assert.ok(other.code !== a.code)
  await waitFor(() => a.members.length === 2 && b.members.length === 2)
  assert.deepEqual(a.members, [{id: 1, name: create.name, online: true}, {id: 2, name: join.name, online: true}])
  assert.deepEqual(a.members, b.members)
  await reject(join, 'room')
  console.log('PASS single-client echo, roster, full room rejected')

  const rounds = soak ? 1501 : 80
  const interval = soak ? 200 : 50
  const start = performance.now()
  for (let i = 0; i < rounds; i++) {
    a.ping(i)
    b.ping(rounds + i)
    await sleep(interval)
    if (soak && (i+1) % 300 === 0) console.log('elapsed ms', Math.round(performance.now()-start), 'responses', a.rtt.length, b.rtt.length)
  }
  await waitFor(() => a.rtt.length === rounds && b.rtt.length === rounds)
  const elapsed = performance.now() - start
  if (soak) assert.ok(elapsed >= 300000)
  console.log('Nominal Hz per direction', 1000 / interval, 'rounds', rounds, 'elapsed ms', Math.round(elapsed))
  summarize('A-B-A', a.rtt)
  summarize('B-A-B', b.rtt)
  assert.deepEqual(a.received, Array.from({length: rounds}, (_, i) => i + rounds))
  assert.deepEqual(b.received, Array.from({length: rounds}, (_, i) => i))
  assert.deepEqual(a.states, a.received)
  assert.deepEqual(b.states, b.received)
  assert.equal(other.members.length, 1)
  assert.equal(other.received.length + other.states.length, 0)
  console.log('PASS bidirectional sequence order, state and room isolation')

  b.ws.terminate()
  await waitFor(() => a.members[1]?.online === false)
  await reject(join, 'room')
  const resume = { type: 'resume', code: b.code, token: b.token }
  const r = await participant(resume)
  assert.ok(r.id === b.id && r.token !== b.token)
  await reject(resume, 'expired')
  await waitFor(() => a.members[1]?.online === true)
  r.ping(999)
  await waitFor(() => r.rtt.length === 1)
  console.log('PASS disconnect, seat reservation, resume, token rotation, replay rejection and echo')

  r.send({ type: 'ping', seq: -1 })
  await closed(r.ws, 1008, 'invalid')
  await waitFor(() => a.members.length === 1)
  const invalid = await participant(join)
  invalid.send({ type: 'state', x: 0, z: 0, yaw: 0, speed: 9999 })
  await closed(invalid.ws, 1008, 'invalid')
  const replacement = await participant(join)
  for (let i = 0; i < 100; i++) replacement.send({ type: 'ping', seq: i })
  await closed(replacement.ws, 1008, 'rate')
  await waitFor(() => a.members.length === 1)
  for (const p of [a, other]) {
    p.send({ type: 'leave' })
    await closed(p.ws, 1000, 'leave')
  }
  await reject(join, 'room')
  console.log('PASS sequence and state range checks, burst limit, leave and empty-room expiry')
  console.log(new Date().toISOString(), 'PASS')
} finally {
  for (const ws of sockets) ws.terminate()
  server.close()
}
