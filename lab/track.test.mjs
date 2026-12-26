import test from 'node:test'
import assert from 'node:assert/strict'
import { grassland, buildTrack, track } from './track.mjs'

test('closed layout, two-way curves, straights and graded sections', () => {
  let spatial = 0, high = 0, up = 0, down = 0, widest = 0, previous = track.at(0)
  const steps = Math.ceil(track.length / .1)
  for (let i = 1; i <= steps; i++) {
    const { x, y, z, halfWidth, rail, slope } = previous
    const next = track.at(i * track.length / steps)
    const chord = Math.hypot(next.x - x, next.y - y, next.z - z)
    assert.ok(chord < .105 && chord > .095)
    assert.ok(halfWidth >= 6 && rail - halfWidth > 3)
    assert.ok(Math.abs(Math.sin(next.yaw - previous.yaw)) < .003)
    spatial += chord
    high = Math.max(high, y)
    widest = Math.max(widest, halfWidth)
    up = Math.max(up, slope)
    down = Math.min(down, slope)
    previous = next
  }
  const curves = track.legs.filter(l => l.k !== 0)
  const straight = track.legs.filter(l => !l.k)
  assert.ok(straight.some(l => l.span > 60))
  assert.ok(track.legs.some((l,i) => i > 0 && l.k * track.legs[i-1].k < 0))
  assert.ok(spatial > 500 && spatial < 700 && widest > 7)
  assert.ok(high > 5 && up > .1 && down < -.1)
  assert.ok(track.at(track.jump.lip).y > 1)
  console.log({ horizontal:track.length, spatial, high, up, down, widest,
    straights:straight.length, curves:curves.length, safePoints:track.safePoints.length })
})

test('surface projections round-trip on both verges and across the seam', () => {
  for (let s = -3; s <= track.length + 3; s += .5) {
    for (const offset of [-track.rail,-5,0,5,track.rail]) {
      const p = track.at(s, offset)
      const q = track.nearest(p.x, p.z)
      assert.ok(Math.abs(p.offset - q.offset) < 1e-7)
      assert.ok(Math.abs(p.y - q.y) < 1e-7)
      assert.ok(Math.abs(Math.sin((p.s - q.s) * Math.PI / track.length)) < 1e-7)
    }
  }
  for (const s of track.safePoints) {
    assert.ok(s < track.jump.start - 5 || s > track.jump.end + 10)
    for (const o of track.obstacles) assert.ok(Math.abs(o.offset) - o.radius > track.at(o.s).halfWidth)
  }
})

test('reject geometry with open seam or impossible rail radius', () => {
  assert.throws(() => buildTrack({...grassland,legs:[[1]]}), /Open track/)
  assert.throws(() => buildTrack({...grassland,legs:[[3,90]]}), /Invalid leg/)
})
