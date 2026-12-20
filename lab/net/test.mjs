import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { createServer as httpsServer } from 'node:https'
import { readFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { attachRooms } from './rooms.mjs'

// Run the probe on a separate ephemeral loopback port even if the preview is live.
delete process.env.WK_ORIGIN
const tls = process.argv.includes('--tls')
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
const rounds = 80

async function waitFor(predicate) {
  const end = performance.now() + 2000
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

async function participant(key) {
  const ws = await open()
  const send = msg => ws.send(JSON.stringify(msg))
  const sent = new Map()
  const rtt = []
  const client = {
    ws, send, rtt, count: 0, received: [],
    ping(seq) {
      sent.set(seq, performance.now())
      send({ type: 'ping', seq })
    }
  }
  ws.on('message', data => {
    const msg = JSON.parse(data)
    if (msg.type === 'joined') client.key = msg.key
    else if (msg.type === 'count') client.count = msg.count
    else if (msg.type === 'ping') {
      client.received.push(msg.seq)
      send({ type: 'pong', seq: msg.seq })
    } else {
      assert.equal(msg.type, 'pong')
      assert.ok(sent.has(msg.seq))
      rtt.push(performance.now() - sent.get(msg.seq))
      sent.delete(msg.seq)
    }
  })
  send(key ? { type: 'join', key } : { type: 'create' })
  await waitFor(() => client.key && client.count)
  assert.ok(/^[\w-]{22}$/.test(client.key))
  if (key) assert.ok(key === client.key)
  return client
}

async function reject(message) {
  const ws = await open()
  ws.send(message)
  const [code] = await once(ws, 'close', { signal: AbortSignal.timeout(2000) })
  assert.equal(code, 1008)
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
  await reject(Buffer.from('{"type":"create"}'))
  await reject(JSON.stringify({ type: 'create', extra: 1 }))
  await reject(JSON.stringify({ type: 'join', key: 'invalid' }))
  console.log('PASS cross-origin, binary, malformed input, extra field, missing room rejected')

  const a = await participant()
  const b = await participant(a.key)
  const other = await participant()
  assert.ok(other.key !== a.key)
  await waitFor(() => a.count === 2 && b.count === 2)
  await reject(JSON.stringify({ type: 'join', key: a.key }))
  console.log('PASS full room rejected')

  const start = performance.now()
  for (let i = 0; i < rounds; i++) {
    a.ping(i)
    b.ping(rounds + i)
    await sleep(50)
  }
  await waitFor(() => a.rtt.length === rounds && b.rtt.length === rounds)
  console.log('Nominal 20 Hz each, rounds', rounds, 'elapsed ms', Math.round(performance.now()-start))
  summarize('A-B-A', a.rtt)
  summarize('B-A-B', b.rtt)
  assert.deepEqual(a.received, Array.from({length: rounds}, (_, i) => i + rounds))
  assert.deepEqual(b.received, Array.from({length: rounds}, (_, i) => i))
  assert.equal(other.count, 1)
  assert.equal(other.received.length, 0)
  console.log('PASS bidirectional sequence order and room isolation')

  b.send({ type: 'ping', seq: -1 })
  assert.equal((await once(b.ws, 'close'))[0], 1008)
  await waitFor(() => a.count === 1)
  const replacement = await participant(a.key)
  await waitFor(() => a.count === 2)
  replacement.ping(999)
  await waitFor(() => replacement.rtt.length === 1)
  console.log('PASS range check, disconnect notification, rejoin and echo')

  for (let i = 0; i < 100; i++) replacement.send({ type: 'ping', seq: i })
  assert.equal((await once(replacement.ws, 'close'))[0], 1008)
  await waitFor(() => a.count === 1)
  a.ws.close()
  await once(a.ws, 'close')
  // Let the server observe the close before attempting to reuse the key.
  await sleep(50)
  await reject(JSON.stringify({ type: 'join', key: a.key }))
  console.log('PASS burst limit and empty-room expiry')
} finally {
  for (const ws of sockets) ws.terminate()
  server.close()
}
