import { sendPose, remotePose } from './link.mjs'
import { createMetrics } from './metrics.mjs'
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
  const canvas = document.querySelector('canvas')
  const draw = stage(canvas)
  const speed = document.querySelector('#speed')
  const distance = document.querySelector('#distance')
  const bar = document.querySelector('.bar i')
  const panel = document.querySelector('#performance')
  const mode = document.querySelector('#mode')
  let cars = 1
  const metrics = createMetrics(canvas, value => {
    cars = value
    reset()
  })
  let rig, ended, accumulator, last
  function reset() {
    clear()
    rig = makeRig()
    ended = false
    accumulator = 0
    last = performance.now()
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
    button.onpointercancel = button.onpointerup = button.onlostpointercapture = e => {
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
  function suspend() {
    clear()
    last = performance.now()
    metrics.pause()
  }
  for (const type of ['blur', 'pagehide', 'pageshow', 'orientationchange']) {
    window.addEventListener(type, suspend)
  }
  document.addEventListener('visibilitychange', suspend)
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault()
    suspend()
    hint.hidden = false
    hint.textContent = '图形中断，等待恢复'
  })
  canvas.addEventListener('webglcontextrestored', () => { suspend(); reset() })
  function frame(now) {
    const elapsed = now - last
    const dt = Math.max(0, Math.min(0.15, elapsed / 1000))
    last = now
    if (modal.open || panel.open || document.hidden || draw.lost()) {
      if (held.size) clear()
      metrics.pause()
      return requestAnimationFrame(frame)
    }
    metrics.frame(now)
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
    const v = rig.body.velocity.length()
    const q = rig.body.quaternion
    const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y ** 2 + q.x ** 2))
    sendPose({ x: p.x, z: p.z, yaw, speed: v })
    const peer = remotePose()
    draw(rig, cars, peer, now)
    const label = cars > 1 ? cars + ' 车压力测试' :
      peer ? '对端 ' + Math.round(peer.speed * 3.6) + ' km/h' : '单车'
    if (mode.textContent !== label) mode.textContent = label
    speed.textContent = Math.round(v * 3.6)
    distance.textContent = Math.min(spec.end, Math.max(0, Math.round(-p.z)))
    bar.style.width = Math.min(100, v / spec.limit * 100) + '%'
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
try { start() } catch (error) {
  console.error(error)
  hint.textContent = '3D 初始化失败，请检查 WebGL 2 支持'
}
