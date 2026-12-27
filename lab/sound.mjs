// One local Web Audio graph. No downloads, microphones or audio before a gesture.
const clamp = v => Math.max(0, Math.min(1, v))

// One short pitch bend and a filtered burst per event, both under the master gain.
// Start Hz, end Hz, seconds, tone level, noise level.
const cues = {
  crunch:[1640,830,.21,.048,.15],pass:[470,1020,.24,.18,.02],trick:[320,1540,.4,.18,.22],
  puddle:[1460,320,.25,.04,.35],quicksand:[296,94,.43,.05,.33],
  pad:[175,950,.43,.15,.35],crate:[520,62,.19,.18,.58],rock:[155,42,.29,.2,.42],gate:[820,120,.24,.14,.38],
  pickup:[690,1520,.16,.16,.04], swap:[550,780,.075,.09,0],
  rocket:[340,1250,.3,.11,.38], water:[680,115,.25,.16,.16],
  banana:[445,260,.11,.14,.04], shield:[390,810,.28,.16,.12],
  team:[425,1160,.32,.15,.14], boost:[130,630,.32,.13,.43],
  hit:[245,55,.24,.21,.39], block:[1480,680,.18,.14,.18],
  ice:[1950,475,.32,.14,.17], cloud:[260,68,.5,.13,.2],
  tornado:[115,780,.48,.14,.45], super:[78,1100,.41,.14,.5],
  freeze:[2160,153,.38,.17,.29], storm:[320,46,.5,.2,.4],
  shatter:[2010,245,.25,.18,.41], splash:[895,110,.28,.16,.45],
  count:[480,440,.13,.15,0], start:[910,1550,.33,.19,.07],
  flag:[550,1600,.46,.17,.14],
  boom:[152,38,.54,.26,.65], gust:[1040,121,.82,.12,.54],
  deflected:[1420,387,.25,.13,.18],
  landed:[620,2080,.32,.22,.06], slip:[1250,145,.47,.14,.33]
}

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
  const chirp = ctx.createOscillator()
  const tone = channel(chirp)
  chirp.start()
  const puff = ctx.createBiquadFilter()
  puff.type = 'bandpass'
  noise.connect(puff)
  const breath = channel(puff)
  let nextHit = 0, previousBoost = 0

  function pulse(gain, amplitude, t, duration) {
    gain.cancelScheduledValues(t)
    gain.setValueAtTime(gain.value, t)
    gain.linearRampToValueAtTime(amplitude, t + .004)
    gain.exponentialRampToValueAtTime(.0001, t + duration)
    gain.setValueAtTime(0, t + duration)
  }

  // Dedicated alarm so an immediate pickup or item release cannot silence the warning.
  const alarm = ctx.createOscillator()
  alarm.type = 'triangle'
  const alert = channel(alarm)
  alarm.start()
  function item(type,gain=1) {
    if(type==='finalLap'){
      const siren=ctx.createOscillator(), level=channel(siren), now=ctx.currentTime
      siren.type='sawtooth'
      for(const delay of [0,.22,.44]){
        const t=now+delay
        siren.frequency.setValueAtTime(740,t)
        siren.frequency.exponentialRampToValueAtTime(1580,t+.16)
        level.setValueAtTime(0,t)
        level.linearRampToValueAtTime(.23*gain,t+.012)
        level.exponentialRampToValueAtTime(.0001,t+.19)
      }
      siren.start(now)
      siren.stop(now+.66)
      return
    }
    if (type==='warning') {
      const t=ctx.currentTime
      alarm.frequency.cancelScheduledValues(t)
      alert.cancelScheduledValues(t)
      for (const offset of [0,.17,.45]) {
        const start=t+offset
        alarm.frequency.setValueAtTime(880,start)
        alarm.frequency.exponentialRampToValueAtTime(1350,start+.07)
        alert.setValueAtTime(0,start)
        alert.linearRampToValueAtTime(.26,start+.012)
        alert.exponentialRampToValueAtTime(.0001,start+.13)
      }
      return
    }
    if (type==='block' || type==='shatter') {
      alert.cancelScheduledValues(ctx.currentTime)
      alert.setTargetAtTime(0,ctx.currentTime,.012)
    }
    if (!Array.isArray(cues[type])) return
    const [from,to,length,level,air] = cues[type]
    const t = ctx.currentTime
    for (const [source,k] of [[chirp,1],[puff,2]]) {
      source.frequency.cancelScheduledValues(t)
      source.frequency.setValueAtTime(k*from,t)
      if(type==='gust' || type==='slip' || type==='splash') {
        source.frequency.exponentialRampToValueAtTime(k*from*.31,t+length*.32)
        source.frequency.exponentialRampToValueAtTime(k*from*1.08,t+length*.61)
      }
      source.frequency.exponentialRampToValueAtTime(k*to,t+length)
    }
    pulse(tone,level*gain,t,length)
    pulse(breath,air*gain,t,length)
  }

  function update({ speed = 0, drive, reverse, brake, grounded, impact = 0, landing = 0, drifting, charge = 0, boost = 0, thrust=0 }) {
    const t = ctx.currentTime
    const pace = clamp(Math.abs(speed) / 32)
    const power = (drive || reverse) && !brake
    boost=Math.max(boost,thrust>1?.12+.05*thrust:thrust===1?.18:0)
    const rev = 43 + 108 * pace + (boost>0 ? 24+thrust*7 : 0) + (power ? (grounded ? 14 : 30) : 0)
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
      for (const param of [scrub, crunch, thud, blast, tone, breath, alert]) {
        param.cancelScheduledValues(t + .016)
        param.setValueAtTime(0, t + .016)
      }
    }
  }
  return { update, fade, item }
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
  function item(type,gain=1) {
    if (gain>0 && active && volume>0 && ctx.state==='running') graph.item(type,gain)
  }
  return { unlock, setVolume, update, pause, item, context:()=>ctx }
}
