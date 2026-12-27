const bindings = {
  ArrowUp:'drive', KeyW:'drive', ArrowDown:'brake', KeyS:'brake', Space:'brake',
  ArrowLeft:'left', KeyA:'left', ArrowRight:'right', KeyD:'right', KeyX:'reverse',
  ShiftLeft:'drift', ShiftRight:'drift'
}

// Independent keys and pointer IDs let a player release any one of several held controls.
export function controls({ active, unlock, reset, toggle, use, swap }) {
  const held = new Map()
  const buttons = [...document.querySelectorAll('[data-act]')]
  const input = { drive:false, brake:false, reverse:false, drift:false, steer:0 }
  function sync() {
    const down = new Set(held.values())
    for (const b of buttons) b.classList.toggle('on', down.has(b.dataset.act))
    input.drive = down.has('drive') && !down.has('reverse')
    input.brake = down.has('brake')
    input.reverse = down.has('reverse') && !down.has('drive')
    input.drift = down.has('drift')
    input.steer = Number(down.has('left')) - Number(down.has('right'))
  }
  function release() { held.clear(); sync() }
  for (const button of buttons) {
    button.onpointerdown = e => {
      if (!active() || e.button !== 0) return
      e.preventDefault()
      try { unlock() } catch {}
      try { button.setPointerCapture(e.pointerId) } catch {}
      held.set(e.pointerId, button.dataset.act)
      sync()
    }
    button.onpointerup = button.onpointercancel = button.onlostpointercapture = e => {
      if (held.delete(e.pointerId)) sync()
    }
    button.oncontextmenu = e => e.preventDefault()
  }
  // A WebView may reject pointer capture or send up outside the button.
  for(const name of ['pointerup','pointercancel']) window.addEventListener(name,e=>{
    if(held.delete(e.pointerId)) sync()
  },true)
  window.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.repeat) {
      if (active() && bindings[e.code]) e.preventDefault()
      return
    }
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (!document.querySelector('dialog[open]')) {
        e.preventDefault()
        toggle()
      }
      return
    }
    if (!active()) return
    if (e.code==='KeyC' || e.code==='KeyE' || e.code==='KeyN') {
      e.preventDefault()
      return e.code==='KeyC' ? swap() : use(e.code==='KeyN'?'nitro':'use')
    }
    if (e.code === 'KeyR') return reset()
    if (bindings[e.code]) {
      e.preventDefault()
      try { unlock() } catch {}
      held.set(e.code,bindings[e.code])
      sync()
    }
  })
  window.addEventListener('keyup', e => { if (held.delete(e.code)) sync() })
  return { input, release }
}
