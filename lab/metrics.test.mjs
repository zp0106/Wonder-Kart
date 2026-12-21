import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FrameStats } from './metrics.mjs'

test('ten minutes at 120 Hz retain all samples, including an early hitch', () => {
  const stats = new FrameStats()
  stats.frame(0)
  stats.frame(250)
  for (let i = 1; i <= 72000; i++) stats.frame(250 + 1000 * i / 120)
  const result = stats.summary()
  assert.equal(result.frames, 72001)
  assert.equal(Math.round(result.durationMs), 600250)
  assert.equal(result.hitches, 1)
  assert.equal(result.minFps, 4)
  assert.ok(Math.abs(result.avgFps - 119.95) < .01)
  assert.ok(Math.abs(result.p95Ms - 1000 / 120) < .001)
  assert.ok(result.lowFps < result.avgFps)
  assert.equal(result.full, false)
})

test('nearest-rank P95, slowest 1% mean, minimum and >=100 ms hitches', () => {
  const stats = new FrameStats()
  let now = 0
  stats.frame(now)
  for (const dt of [...Array(188).fill(10), ...Array(10).fill(20), 100, 300]) {
    stats.frame(now += dt)
  }
  const result = stats.summary()
  assert.equal(result.frames, 200)
  assert.equal(result.durationMs, 2480)
  assert.equal(result.avgFps, 200000 / 2480)
  assert.equal(result.p95Ms, 20)
  assert.equal(result.minFps, 1000 / 300)
  assert.equal(result.lowFps, 5)
  assert.equal(result.hitches, 2)
})

test('pauses omit gaps, repeated timestamps are ignored, reset clears old data', () => {
  const stats = new FrameStats()
  assert.equal(stats.summary().avgFps, null)
  for (const t of [0, 20, 20, NaN, 19, 40]) stats.frame(t)
  stats.pause()
  stats.pause()
  stats.frame(60000)
  stats.frame(60010)
  const result = stats.summary()
  assert.equal(result.frames, 3)
  assert.equal(result.durationMs, 50)
  assert.equal(result.hitches, 0)
  assert.equal(result.lowFps, null)
  stats.reset()
  assert.equal(stats.summary().frames, 0)
  assert.equal(stats.summary().minFps, null)
  assert.equal(stats.summary().durationMs, 0)
})

test('one-second live update does not blend samples across pauses', () => {
  const stats = new FrameStats()
  for (let i = 0; i <= 100; i++) stats.frame(i * 10)
  assert.equal(stats.summary().liveFps, 100)
  stats.pause()
  for (let i = 0; i <= 50; i++) stats.frame(2000 + i * 20)
  assert.equal(stats.summary().liveFps, 50)
  assert.equal(stats.summary().avgFps, 75)
})
