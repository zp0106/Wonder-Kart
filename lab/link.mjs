const el = id => document.getElementById(id)
const modal = document.querySelector('dialog')
const key = el('key')
const state = text => { el('state').textContent = text }
el('room').onclick = () => modal.showModal()
el('close').onclick = () => modal.close()
el('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(key.value)
    el('copy').textContent = '已复制'
  } catch {
    key.select()
    el('copy').textContent = '请手动复制'
  }
}

function connect(create) {
  const code = key.value.trim()
  if (!create && !/^[\w-]{22}$/.test(code)) return state('请输入完整的 22 位密钥')
  const url = new URL('/room', location.href)
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  const ws = new WebSocket(url)
  let timer, seq = 0, missed = 0, left = false
  const pending = new Map(), samples = []
  const send = msg => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg))
  }
  const stats = el('stats')
  function ping() {
    const now = performance.now()
    for (const [n, start] of pending) {
      if (now - start >= 3000) {
        missed++
        pending.delete(n)
      }
    }
    if (seq < 1500) {
      pending.set(++seq, now)
      send({ type: 'ping', seq })
    }
    const sorted = samples.slice().sort((a, b) => a - b)
    const ms = p => sorted.length ? sorted[Math.ceil(p * sorted.length) - 1].toFixed(1) : '–'
    stats.textContent = '收到 ' + samples.length + ' · 超时 ' + missed + ' · P50 ' + ms(.5) + ' / P95 ' + ms(.95) + ' ms'
    if (seq === 1500 && !pending.size) {
      clearInterval(timer)
      state('已采样约 5 分钟，请记录结果后断开')
    }
  }
  key.readOnly = true
  el('before').hidden = true
  el('after').hidden = false
  el('copy').disabled = true
  el('copy').textContent = '复制密钥'
  el('leave').onclick = () => { left = true; ws.close() }
  stats.textContent = ''
  state('正在建立连接…')
  ws.onopen = () => send(create ? { type: 'create' } : { type: 'join', key: code })
  ws.onmessage = e => {
    const msg = JSON.parse(e.data)
    if (msg.type === 'joined') {
      key.value = msg.key
      el('copy').disabled = false
    } else if (msg.type === 'count') {
      clearInterval(timer)
      pending.clear()
      if (msg.count === 2) {
        state('2/2 已连接 · 每秒 5 次往返测试')
        seq = missed = samples.length = 0
        timer = setInterval(ping, 200)
      } else state('1/2 等待另一端加入')
    } else if (msg.type === 'ping') send({ type: 'pong', seq: msg.seq })
    else if (msg.type === 'pong' && pending.has(msg.seq)) {
      const rtt = performance.now() - pending.get(msg.seq)
      if (rtt < 3000) samples.push(rtt)
      else missed++
      pending.delete(msg.seq)
    }
  }
  ws.onclose = e => {
    clearInterval(timer)
    key.value = ''
    key.readOnly = false
    el('before').hidden = false
    el('after').hidden = true
    state(left ? '已退出房间' : '连接关闭 (' + e.code + ')，请检查网络、密钥、房间人数和服务支持')
  }
}
el('create').onclick = () => connect(true)
el('join').onclick = () => connect(false)
