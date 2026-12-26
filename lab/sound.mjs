// One local Web Audio graph. No downloads, microphones or audio before a gesture.
const clamp = v => Math.max(0, Math.min(1, v))

function buildGraph(ctx) {
  const master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)

  function channel(source) {
    const gain = ctx.createGain()
    gain.gain.value = 0
    source.connect(gain)
    gain.connect(master)
    return gain.gain
  }

  // Pulse train with a stronger second harmonic for small speakers.
  const motor = ctx.createOscillator()
  const harmonics = new Float32Array([0, .7, 1, .36, .24, .15, .12, .05, .04])
  motor.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(harmonics.length), harmonics))
  motor.frequency.value = 43
  const engine = channel(motor)
  motor.start()

  // Retune the same short noise loop for tire scrub and contact transients.
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  const noise = ctx.createBufferSource()
  noise.buffer = buffer
  noise.loop = true
  const tires = ctx.createBiquadFilter()
  tires.type = 'bandpass'
  tires.Q.value = 1.5
  noise.connect(tires)
  const scrub = channel(tires)
  const hit = ctx.createBiquadFilter()
  hit.type = 'lowpass'
  noise.connect(hit)
  const crunch = channel(hit)
  noise.start()
  const knock = ctx.createOscillator()
  const thud = channel(knock)
  knock.start()
  // Both tires and exhaust use one noise buffer. A separate filter keeps
  // the boost sweep independent from collision and landing transients.
  const jet = ctx.createBiquadFilter()
  jet.type = 'bandpass'
  jet.Q.value = .85
  noise.connect(jet)
  const blast = channel(jet)
  let nextHit = 0, previousBoost = 0

  function pulse(gain, amplitude, t, duration) {
    gain.cancelScheduledValues(t)
    gain.setValueAtTime(gain.value, t)
    gain.linearRampToValueAtTime(amplitude, t + .004)
    gain.exponentialRampToValueAtTime(.0001, t + duration)
    gain.setValueAtTime(0, t + duration)
  }

  function update({ speed = 0, drive, reverse, brake, grounded, impact = 0, landing = 0, drifting, charge = 0, boost = 0 }) {
    const t = ctx.currentTime
    const pace = clamp(Math.abs(speed) / 32)
    const power = (drive || reverse) && !brake
    const rev = 43 + 108 * pace + (boost>0 ? 24 : 0) + (power ? (grounded ? 14 : 30) : 0)
    motor.frequency.setTargetAtTime(rev, t, .085)
    engine.setTargetAtTime(.035 + .055 * pace + (power ? .075 : 0), t, .065)
    const slip = drifting && grounded
    tires.Q.setTargetAtTime(slip ? 4 : 1.5, t, .04)
    tires.frequency.setTargetAtTime(slip ? 1250 + 1600 * charge : 950 + pace * 1150, t, .04)
    scrub.setTargetAtTime(slip ? .23 + .21 * charge : brake && grounded ? .27 * pace : 0, t, .03)
    if (boost > previousBoost) {
      jet.frequency.cancelScheduledValues(t)
      jet.frequency.setValueAtTime(3200, t)
      jet.frequency.exponentialRampToValueAtTime(420, t + .34)
    }
    blast.setTargetAtTime(.48 * clamp(boost * 4), t, .023)
    previousBoost = boost

    // Suppress persistent wall contact, tiny suspension taps and overlapping hits.
    const crash = impact >= 1.2
    if (t < nextHit || (!crash && landing < .9)) return
    nextHit = t + .16
    const force = crash ? clamp(impact / 10) : clamp(landing / 5)
    hit.frequency.value = crash ? 3400 : 700
    knock.frequency.setValueAtTime(crash ? 190 : 112, t)
    knock.frequency.exponentialRampToValueAtTime(52, t + .12)
    pulse(crunch, (.15 + .32 * force) * (crash ? 1 : .45), t, .13)
    pulse(thud, .1 + .21 * force, t, .16)
  }

  function fade(volume) {
    const t = ctx.currentTime
    const gain = master.gain
    gain.cancelScheduledValues(t)
    gain.setValueAtTime(gain.value, t)
    gain.linearRampToValueAtTime(volume, t + .016)
    if (!volume) {
      for (const param of [scrub, crunch, thud, blast]) {
        param.cancelScheduledValues(t + .016)
        param.setValueAtTime(0, t + .016)
      }
    }
  }
  return { update, fade }
}

export function createSound() {
  let ctx, graph, active = false, volume = .5
  function unlock() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Audio) return
    try {
      if (!graph || ctx.state === 'closed') {
        // If a rebuild fails, never retain a graph bound to the closed context.
        graph = undefined
        ctx = new Audio()
        graph = buildGraph(ctx)
        active = false
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {})
    } catch {
      // Audio can be unavailable or blocked. Driving remains available.
      if (!graph) ctx?.close?.().catch(() => {})
    }
  }
  function setVolume(value) {
    volume = Number.isFinite(value) ? clamp(value) : 0
    if (active) graph.fade(volume)
  }
  function update(frame) {
    if (!graph || ctx.state !== 'running') return
    if (!active) {
      active = true
      graph.fade(volume)
    }
    if (volume > 0) graph.update(frame)
  }
  function pause() {
    if (active) graph.fade(0)
    active = false
  }
  return { unlock, setVolume, update, pause }
}
