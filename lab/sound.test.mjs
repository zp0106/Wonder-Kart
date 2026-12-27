import test from 'node:test'
import assert from 'node:assert/strict'
import { createSound } from './sound.mjs'

// Capture Web Audio scheduling, not device playback. No microphone or sound output.
function parameter() {
  return {
    value: 0, peaks: [],
    setValueAtTime(v) { this.value = v },
    setTargetAtTime(v) { this.value = v },
    linearRampToValueAtTime(v) { this.peaks.push(v); this.value = v },
    exponentialRampToValueAtTime(v) { this.value = v },
    cancelScheduledValues() {}
  }
}

function fixture(t) {
  const contexts = []
  const node = () => ({ connect() {}, start() {}, frequency: parameter() })
  class Context {
    currentTime = 0
    sampleRate = 44100
    state = 'suspended'
    gains = []
    filters = []
    motors = []
    constructor() { contexts.push(this) }
    async resume() { this.state = 'running' }
    async close() { this.state = 'closed' }
    createGain() {
      const gain = parameter()
      this.gains.push(gain)
      return { ...node(), gain }
    }
    createBuffer(_, n) { return { getChannelData: () => new Float32Array(n) } }
    createBufferSource() { return node() }
    createPeriodicWave() {}
    createOscillator() {
      const source = { ...node(), setPeriodicWave() {} }
      this.motors.push(source.frequency)
      return source
    }
    createBiquadFilter() {
      const filter = { ...node(), Q: parameter() }
      this.filters.push(filter)
      return filter
    }
  }
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext')
  globalThis.AudioContext = Context
  t.after(() => {
    if (saved) Object.defineProperty(globalThis, 'AudioContext', saved)
    else delete globalThis.AudioContext
  })
  return contexts
}

test('sound waits for unlock, reuses the graph and respects mute, pause and volume', t => {
  const contexts = fixture(t)
  const sound = createSound()
  sound.setVolume(.35)
  sound.update({ drive:true })
  assert.equal(contexts.length, 0)
  sound.unlock()
  sound.unlock()
  assert.equal(contexts.length, 1)
  const ctx = contexts[0]
  const [master] = ctx.gains
  assert.equal(master.value, 0)
  sound.update({})
  assert.equal(master.value, .35)
  sound.setVolume(0)
  sound.update({ impact:8 })
  assert.equal(master.value, 0)
  sound.setVolume(2)
  assert.equal(master.value, 1)
  sound.pause()
  sound.setVolume(.4)
  assert.equal(master.value, 0)
  ctx.state = 'interrupted'
  sound.update({})
  assert.equal(master.value, 0)
  sound.unlock()
  sound.update({})
  assert.equal(master.value, .4)
  assert.equal(contexts.length, 1)
})

test('engine revs with speed, tire noise requires ground, impact and landing differ', t => {
  const contexts = fixture(t)
  const sound = createSound()
  sound.unlock()
  const ctx = contexts[0]
  const [,motor,braking,impact,thud] = ctx.gains
  sound.update({ grounded:true })
  const idle = ctx.motors[0].value
  sound.update({ speed:15, grounded:true, drive:true })
  assert.ok(ctx.motors[0].value > idle && motor.value > 0)
  sound.update({ speed:-5, grounded:true, reverse:true })
  assert.ok(ctx.motors[0].value > idle)
  sound.update({ speed:15, brake:true, grounded:true })
  assert.ok(braking.value > 0)
  sound.update({ speed:15, brake:true, grounded:false })
  assert.equal(braking.value, 0)
  sound.update({ impact:.1, landing:.1 })
  assert.equal(thud.peaks.length, 0)
  sound.update({ impact:8 })
  const cutoff = ctx.filters[1].frequency.value
  assert.ok(impact.peaks[0] > 0 && thud.peaks[0] > 0)
  ctx.currentTime += .04
  sound.update({ impact:8 })
  assert.equal(thud.peaks.length, 1)
  ctx.currentTime += .2
  sound.update({ landing:3 })
  assert.equal(thud.peaks.length, 2)
  assert.ok(impact.peaks[1] > 0 && ctx.filters[1].frequency.value < cutoff)
})

test('closed or unavailable audio can retry without leaking a partially built context', t => {
  const contexts = fixture(t)
  const Audio = globalThis.AudioContext
  const sound = createSound()
  sound.unlock()
  contexts[0].state = 'closed'
  globalThis.AudioContext = class extends Audio {
    createGain() { throw Error('unavailable') }
  }
  sound.unlock()
  sound.update({ speed:5 })
  assert.equal(contexts[1].state, 'closed')
  globalThis.AudioContext = Audio
  sound.unlock()
  sound.update({ speed:5 })
  assert.equal(contexts[2].state, 'running')
  assert.ok(contexts[2].gains[0].value > 0)
})

test('drift scrub follows charge and grounded state, boost decays and mutes', t => {
  const contexts = fixture(t)
  const sound = createSound()
  sound.unlock()
  const ctx = contexts[0]
  const [, , scrub, , , blast] = ctx.gains
  const drift = { speed:25, grounded:true, drifting:true }
  sound.update(drift)
  const early = scrub.value
  const low = ctx.filters[0].frequency.value
  sound.update({...drift, charge:1})
  assert.ok(early > 0 && scrub.value > early && ctx.filters[0].frequency.value > low)
  sound.update({...drift, grounded:false})
  assert.equal(scrub.value,0)
  sound.update({boost:.6})
  const peak = blast.value
  sound.update({boost:.05})
  assert.ok(peak > blast.value && blast.value > 0)
  sound.update({boost:0})
  assert.equal(blast.value,0)
  sound.update({boost:.8})
  sound.pause()
  assert.equal(blast.value,0)
})

test('item sweeps reuse the unlocked graph, stop on pause and respect mute', t => {
  const contexts = fixture(t)
  const sound = createSound()
  sound.item('pickup')
  assert.equal(contexts.length,0)
  sound.unlock()
  const ctx = contexts[0]
  const tone = ctx.gains[6]
  sound.update({})
  const sounds = new Set()
  for(const type of ['pickup','swap','rocket','water','banana','shield','boost','team','hit','block']) {
    sound.item(type)
    sounds.add(ctx.motors[2].value)
  }
  assert.equal(sounds.size,10)
  assert.equal(ctx.motors.length,4)
  assert.equal(tone.peaks.length,10)
  sound.setVolume(0)
  sound.item('water')
  sound.setVolume(.3)
  sound.pause()
  sound.item('pickup')
  assert.equal(tone.peaks.length,10)
  assert.equal(tone.value,0)
})

test('attacker, victim, skid, defense and warning each produce distinct cues', t=>{
  const contexts=fixture(t), sound=createSound()
  sound.unlock()
  sound.update({})
  const ctx=contexts[0]
  assert.equal(sound.context(),ctx)
  const alarm=ctx.gains.at(-1), events=new Set()
  for(const type of ['landed','hit','slip','block','deflected','gust','splash','boom','storm','freeze']) {
    sound.item(type)
    events.add(ctx.motors[2].value)
  }
  assert.equal(events.size,10)
  sound.item('warning')
  assert.equal(alarm.peaks.length,3)
  sound.item('pickup')
  assert.equal(alarm.peaks.length,3)
  sound.pause()
  assert.equal(alarm.value,0)
  sound.setVolume(0)
  sound.update({})
  sound.item('warning')
  assert.equal(alarm.peaks.length,3)
})
