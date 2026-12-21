import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRig } from './physics.mjs'

function run(rig, frames, input) {
  for (let i = 0; i < frames; i++) rig.step(input)
  const { body, car } = rig
  const { x, y, z } = body.position
  const speed = body.velocity.length()
  const contacts = car.wheelInfos.filter(w => w.isInContact).length
  console.log({ frames, x, y, z, speed, contacts })
  assert.equal(contacts, 4)
  assert.ok(y > 0.45 && y < 0.65)
  return { x, z, speed }
}

test('suspension settles, rear drive accelerates, brake overrides drive', () => {
  const rig = makeRig()
  assert.ok(run(rig, 120).speed < 0.01)
  const moving = run(rig, 180, { drive: true })
  assert.ok(moving.speed > 12 && moving.z < -20 && Math.abs(moving.x) < 0.01)
  const stopped = run(rig, 180, { drive: true, brake: true })
  assert.ok(stopped.speed < 0.1 && stopped.z < moving.z && moving.z - stopped.z < 30)
})

test('opposite steering inputs give symmetric lateral motion', () => {
  const offsets = [-1, 1].map(steer => {
    const rig = makeRig()
    run(rig, 120, { drive: true })
    return run(rig, 36, { drive: true, steer }).x
  })
  assert.ok(offsets[0] > 0.5 && offsets[1] < -0.5)
  assert.ok(Math.abs(offsets[0] + offsets[1]) < 0.05)
})
