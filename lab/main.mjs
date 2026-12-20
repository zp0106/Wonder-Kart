import './link.mjs'
import { stage } from './scene.mjs'
import { makeRig, spec } from './physics.mjs'

const hint = document.querySelector('#hint')
const modal = document.querySelector('dialog')
const buttons = [...document.querySelectorAll('[data-act]')]
const keys = { ArrowUp: 'drive', ArrowDown: 'brake', ArrowLeft: 'left', ArrowRight: 'right' }
const held = new Map()
const pressing = action => [...held.values()].includes(action)
function update() {
  for (const b of buttons) b.classList.toggle('on', pressing(b.dataset.act))
}
function clear() {
  held.clear()
  update()
}

function start() {
  const draw = stage(document.querySelector('canvas'))
  const speed = document.querySelector('#speed')
  const distance = document.querySelector('#distance')
  const bar = document.querySelector('.bar i')
  const fps = document.querySelector('#fps')
  const meter = document.querySelector('#meter')
  const panel = document.querySelector('#performance')
  const intervals = new Float32Array(3600)
  let count = 0
  meter.onclick = () => {
    const values = intervals.slice(0, count).sort()
    const total = values.reduce((sum, value) => sum + value, 0)
    const p95 = values[Math.ceil(values.length * .95) - 1]
    document.querySelector('#reading').textContent = total ?
      values.length + ' 帧 / ' + (total / 1000).toFixed(1) + ' 秒 · 平均 ' +
      (1000 * values.length / total).toFixed(1) + ' FPS · P95 ' + p95.toFixed(1) + ' ms' :
      '等待采样'
    panel.showModal()
  }
  meter.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') meter.click() }
  let rig, ended, accumulator, last, sample, frames
  function reset() {
    clear()
    rig = makeRig()
    ended = false
    accumulator = frames = count = 0
    last = sample = performance.now()
    hint.textContent = '按住油门，开始直线试车'
    hint.hidden = false
  }
  reset()
  document.querySelector('#again').onclick = reset
  for (const button of buttons) {
    button.onpointerdown = e => {
      button.setPointerCapture(e.pointerId)
      held.set(e.pointerId, button.dataset.act)
      update()
    }
    button.onlostpointercapture = e => {
      held.delete(e.pointerId)
      update()
    }
    button.oncontextmenu = e => e.preventDefault()
  }
  window.addEventListener('keydown', e => {
    if (modal.open || panel.open) return
    if (e.code === 'KeyR' && !e.repeat) reset()
    if (keys[e.code]) {
      e.preventDefault()
      held.set(e.code, keys[e.code])
      update()
    }
  })
  window.addEventListener('keyup', e => { held.delete(e.code); update() })
  window.addEventListener('blur', clear)
  document.addEventListener('visibilitychange', () => {
    clear()
    last = sample = performance.now()
    frames = count = 0
  })
  function frame(now) {
    const elapsed = now - last
    const dt = Math.max(0, Math.min(0.15, elapsed / 1000))
    last = now
    if (modal.open || panel.open) {
      clear()
      sample = now
      frames = 0
      return requestAnimationFrame(frame)
    }
    if (elapsed > 0) intervals[count++ % intervals.length] = elapsed
    if (!ended) accumulator += dt
    const input = {
      drive: pressing('drive'), brake: pressing('brake'),
      steer: Number(pressing('left')) - Number(pressing('right'))
    }
    if (!ended && input.drive) hint.hidden = true
    const p = rig.body.position
    while (!ended && accumulator >= spec.dt) {
      rig.step(input)
      accumulator -= spec.dt
      const off = Math.abs(p.x) >= spec.halfWidth - 1 || p.z > 2
      if (off || -p.z >= spec.end) {
        ended = true
        hint.hidden = false
        hint.textContent = (off ? '超出测试区' : '已到终点') + ' · 点右上角 ↻ 重试'
      }
    }
    draw(rig)
    const v = rig.body.velocity.length()
    speed.textContent = Math.round(v * 3.6)
    distance.textContent = Math.min(spec.end, Math.max(0, Math.round(-p.z)))
    bar.style.width = Math.min(100, v / spec.limit * 100) + '%'
    frames++
    if (now - sample >= 1000) {
      fps.textContent = Math.round(frames * 1000 / (now - sample))
      sample = now
      frames = 0
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
try { start() } catch (error) {
  console.error(error)
  hint.textContent = '3D 初始化失败，请检查 WebGL 2 支持'
}
