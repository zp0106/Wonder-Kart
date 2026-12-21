const el = id => document.getElementById(id)
const modal = el('network')
modal.setAttribute('aria-label', '双端通信测试')
modal.innerHTML = `
  <button id="close" autofocus aria-label="关闭">×</button>
  <h2>双端通信测试</h2>
  <p id="state" role="status">未连接 · 仅限受邀测试</p>
  <div id="access">
    <label>测试口令<input type="password" id="pass" autocomplete="off" placeholder="由负责人单独提供" autocapitalize="none"></label>
    <label>临时昵称<input id="name" autocomplete="off" placeholder="可留空，请勿填真实姓名" autocapitalize="none"></label>
  </div>
  <label id="codeLabel">房间码<input id="key" placeholder="加入时填写 6 位数字" autocomplete="off" inputmode="numeric" maxlength="6"></label>
  <div id="before">
    <div class="net-row"><button id="create">创建房间</button><button id="join">加入房间</button></div>
    <button id="diagnose">一键网络诊断 · 单端</button>
    <p>双方输入口令，房主私发房间码。单端诊断只测本机到服务器，不代表异地通信。</p>
  </div>
  <div id="after" hidden>
    <div class="net-row"><button id="copy">复制房间码</button><button id="leave">退出房间</button></div>
    <p id="members"></p>
    <p id="guide">关闭面板可试车。两端保持前台至少 5 分钟，记录结果后退出。短暂掉线将尝试重连。</p>
  </div>
  <p id="stats"></p>
  <details id="context">
    <summary>网页诊断与测试条件</summary>
    <p id="diagnostics"></p>
    <div class="net-row">
      <label>运营商<select id="carrier"><option>运营商未知</option><option>中国移动</option><option>中国联通</option><option>中国电信</option><option>其他</option></select></label>
      <label>网络<select id="line"><option>网络未知</option><option>手机流量</option><option>固定宽带</option><option>切换网络</option></select></label>
      <label>VPN<select id="vpn"><option>VPN 未确认</option><option>VPN 已关</option><option>VPN 已开</option></select></label>
      <label>两端地点<select id="sites"><option>地点未知</option><option>同地</option><option>异地</option></select></label>
    </div>
  </details>
  <button id="copyReport">复制脱敏报告</button>
  <textarea id="reportText" readonly aria-label="测试报告" hidden></textarea>
  <a href="./NOTICES.txt" target="_blank" rel="noopener">第三方许可</a>`

const key = el('key')
const clock = () => performance.now()
const status = text => { el('state').textContent = text }
const protocol = location.protocol === 'https:' ? 'WSS' : 'WS'
const roomUrl = new URL('/room', location.href)
roomUrl.protocol = protocol.toLowerCase() + ':'
const ms = n => n > 0 ? n.toFixed(1) + ' ms' : '缓存、复用或不可测'

function pageReport() {
  const nav = performance.getEntriesByType('navigation')[0]
  const resources = performance.getEntriesByType('resource').filter(r =>
    r.name === new URL('./app.js', location.href).href || r.name === new URL('./style.css', location.href).href)
  const lines = [location.protocol === 'https:' ? '页面 HTTPS 已加载' : '页面 HTTP，未验证 HTTPS']
  if (nav) {
    lines.push('DNS ' + ms(nav.domainLookupEnd - nav.domainLookupStart),
      'TLS ' + ms(nav.secureConnectionStart ? nav.connectEnd - nav.secureConnectionStart : 0),
      '首字节 ' + ms(nav.responseStart - nav.requestStart) + ' · 加载 ' + ms(nav.loadEventEnd))
  } else lines.push('导航计时不可测')
  for (const path of ['app.js', 'style.css']) {
    const r = resources.find(r => new URL(r.name).pathname.endsWith('/' + path))
    lines.push(path + ' ' + (r ? ms(r.duration) + (r.transferSize ?
      ' · ' + r.transferSize + ' B' : ' · 缓存或字节不可测') : '计时不可测'))
  }
  return lines.join('\n')
}

let session, lastReport = ''
el('room').onclick = () => {
  el('diagnostics').textContent = pageReport()
  modal.showModal()
  modal.scrollTop = 0
}
el('close').onclick = () => modal.close()
modal.onclose = () => { el('pass').value = '' }

async function copy(button, field) {
  try {
    await navigator.clipboard.writeText(field.value)
    button.textContent = '已复制'
  } catch {
    field.hidden = false
    field.focus()
    field.select()
    button.textContent = '请手动复制'
  }
}
el('copy').onclick = () => copy(el('copy'), key)
el('copyReport').onclick = () => {
  // Only allow fixed labels, counters and page timings. Never export room data or the URL.
  el('reportText').value = ['奇趣飞车 V0.0.1-R1', new Date().toISOString(),
    ['carrier', 'line', 'vpn', 'sites'].map(id => el(id).value).join(' · ') + '（手填）',
    pageReport(), lastReport || '未进行连接测试'].join('\n')
  copy(el('copyReport'), el('reportText'))
}

function send(payload) {
  const socket = session?.socket
  if (socket?.readyState !== WebSocket.OPEN || socket.bufferedAmount > 8192) return false
  socket.send(JSON.stringify(payload))
  return true
}

export function sendPose({ x, z, yaw, speed }) {
  if (!session?.paired || clock() < session.nextPose) return
  if (![x,z,yaw,speed].every(Number.isFinite)) return
  if (send({ type: 'state', x, z, yaw, speed })) {
    session.nextPose = clock() + 100
    session.sentPoses++
  }
}

export function remotePose() {
  return session?.paired && clock() - session.lastPose < 1500 ? session.pose : null
}

const reasons = {
  disabled: '此服务未启用联机',
  auth: '口令无效',
  room: '房间不存在、已满或已失效',
  expired: '重连凭证失效，请重新加入',
  invalid: '输入无效，请检查昵称与房间码',
  rate: '请求过于频繁，请稍后重试',
  replaced: '连接已由新会话接管'
}

function begin(mode) {
  if (session) return
  const diagnostic = mode === 'diagnose'
  const name = el('name').value.trim() || '试车员' + Math.floor(1000 + Math.random() * 9000)
  let pass = el('pass').value
  const code = key.value.trim()
  if ([...pass.trim()].length < 12) return status('请输入至少 12 字符的测试口令')
  if (!/^[\p{L}\p{N}_-]{1,12}$/u.test(name)) return status('昵称限 1–12 个文字、数字、下划线或短横线')
  if (mode === 'join' && !/^\d{6}$/.test(code)) return status('请输入 6 位数字房间码')
  if (protocol === 'WS' && !['127.0.0.1','localhost','[::1]'].includes(location.hostname))
    return status('跨设备测试请使用 HTTPS，口令未发送')

  const run = session = { paired:false, sentPoses:0, nextPose:0 }
  const pending = new Map(), samples = []
  const started = clock()
  let connected = false, lastReply, retry, disconnected, interruptions = 0, resumes = 0
  let token, pairedAt, previousSeq, lastAck, nextEcho, echoSeq = 0, rtt, opened
  let seq = 0, missed = 0, disorder = 0, gaps = 0, receivedPoses = 0, peerBreaks = 0
  let continuous = 0, longest = 0, worstResume = 0, lastTick = started
  const kind = diagnostic ? '单端至服务器' : '双端往返'
  key.value = ''
  key.readOnly = true
  el('pass').value = ''
  el('access').hidden = el('before').hidden = el('after').hidden = false
  el('access').hidden = el('before').hidden = true
  el('codeLabel').hidden = el('guide').hidden = diagnostic
  el('copy').disabled = true
  el('copy').textContent = '复制房间码'
  el('copyReport').textContent = '复制脱敏报告'
  el('reportText').hidden = true
  el('leave').textContent = diagnostic ? '取消诊断' : '退出房间'
  el('members').textContent = ''
  if (diagnostic) el('context').open = true
  modal.scrollTop = 0

  function measure(now) {
    const sorted = samples.slice().sort((a,b) => a - b)
    const q = p => sorted.length ? sorted[Math.ceil(p * sorted.length)-1].toFixed(1) : '–'
    const success = seq - pending.size
    const ratio = success ? (100 * sorted.length / success).toFixed(2) + '%' : '–'
    continuous = run.paired ? Math.floor((now - pairedAt) / 1000) : 0
    longest = Math.max(longest, continuous)
    const lines = [
      '收到 ' + sorted.length + ' / ' + seq + ' · 超时或中断 ' + missed + ' · 待回 ' + pending.size,
      '成功率 ' + ratio + ' · P50 ' + q(.5) + ' / P95 ' + q(.95) + ' ms',
      protocol + ' ' + kind + ' · 乱序/重复 ' + disorder,
      '握手 ' + (opened == null ? '未完成' : ms(opened)) + ' · 总时长 ' + Math.floor((now-started)/1000) + ' 秒'
    ]
    if (!diagnostic) lines.push(
      '连续双在线 ' + continuous + ' 秒 · 最长 ' + longest + ' 秒',
      '本端断线 ' + interruptions + ' · 恢复 ' + resumes + ' · 最慢 ' + (resumes ? ms(worstResume) : '–'),
      '双端中断 ' + peerBreaks + ' · 对端序号缺口 ' + gaps,
      '车辆状态发送 ' + run.sentPoses + ' · 收到 ' + receivedPoses,
      '目标 300 秒 · P95 ≤150 ms · 成功率 ≥99%')
    el('stats').textContent = lines.join('\n')
    lastReport = el('state').textContent + '\n' + el('stats').textContent
  }

  function unpair() {
    if (run.paired) peerBreaks++
    run.paired = false
    run.pose = null
    previousSeq = null
    missed += pending.size
    pending.clear()
  }
  function finish(text) {
    if (session !== run) return
    clearInterval(timer)
    clearTimeout(retry)
    if (connected) send({ type:'leave' })
    run.socket?.close()
    missed += pending.size
    pending.clear()
    status(text)
    measure(clock())
    session = null
    token = pass = key.value = ''
    key.readOnly = false
    el('room').classList.remove('connected')
    el('after').hidden = true
    el('before').hidden = el('access').hidden = el('codeLabel').hidden = false
    el('members').textContent = ''
    modal.scrollTop = 0
  }

  function drop() {
    if (session !== run) return
    connected = false
    run.socket?.close()
    run.socket = null
    if (!token || diagnostic) return finish('连接失败，请检查网络和 ' + protocol + ' 服务')
    if (!disconnected) {
      disconnected = clock()
      interruptions++
      unpair()
    }
    el('room').classList.remove('connected')
    el('members').textContent = ''
    status('连接中断，尝试重连…')
    retry = setTimeout(connect, 1000)
  }

  function connect() {
    if (!token) status('正在连接 ' + protocol + '…')
    let socket
    try { socket = run.socket = new WebSocket(roomUrl.href) }
    catch { return drop() }
    lastReply = clock()
    socket.onopen = () => {
      if (session !== run || socket !== run.socket) return socket.close()
      opened ??= clock() - started
      send(token ? { type:'resume', code:key.value, token } :
        mode === 'join' ? { type:'join', pass, name, code } : { type:'create', pass, name })
      pass = ''
    }
    socket.onclose = e => {
      if (session !== run || socket !== run.socket) return
      if (e.code === 1008) return finish(reasons[e.reason] || '请求被拒绝')
      drop()
    }
    socket.onmessage = e => {
      if (session !== run || socket !== run.socket) return
      const msg = JSON.parse(e.data)
      const now = clock()
      if (msg.type === 'joined') {
        connected = true
        nextEcho = lastReply = now
        if (disconnected) {
          resumes++
          worstResume = Math.max(worstResume, now - disconnected)
          disconnected = null
        }
        token = msg.token
        key.value = msg.code
        el('copy').disabled = diagnostic
        el('room').classList.add('connected')
        if (diagnostic) status('单端诊断中 · 共 6 次服务器往返')
      } else if (msg.type === 'members' && !diagnostic) {
        const count = msg.members.filter(m => m.online).length
        el('members').textContent = msg.members.map(m => m.name + (m.online ? ' 在线' : ' 离线')).join(' · ')
        if (count === 2 && !run.paired) {
          run.paired = true
          pairedAt = now
        } else if (count < 2) unpair()
        status(count === 2 ? '2/2 已连接 · 每秒 2 次往返' : '1/2 等待另一端加入')
      } else if (msg.type === 'state' && run.paired) {
        const {x,z,yaw,speed} = msg
        run.pose = {x,z,yaw,speed}
        run.lastPose = now
        receivedPoses++
      } else if (msg.type === 'ping' && run.paired) {
        if (previousSeq != null) {
          if (msg.seq <= previousSeq) disorder++
          else gaps += msg.seq - previousSeq - 1
        }
        previousSeq = msg.seq
        send({ type:'pong', seq:msg.seq })
      } else if (msg.type === 'echo' || msg.type === 'pong') {
        if (msg.type === 'echo') lastReply = now
        if (diagnostic !== (msg.type === 'echo')) return
        if (msg.seq <= lastAck) disorder++
        lastAck = msg.seq
        if (!pending.has(msg.seq)) return
        rtt = now - pending.get(msg.seq)
        pending.delete(msg.seq)
        if (rtt < 3000) samples.push(rtt)
        else missed++
      }
    }
  }

  function tick() {
    const now = clock()
    if (disconnected && now-disconnected > 20000) return finish('重连超时，请重新加入')
    if (run.socket && now - lastReply >= 8000) return drop()
    if (now - lastTick > 3000 && run.paired) {
      pairedAt = now
      peerBreaks++
    }
    lastTick = now
    for (const [id, start] of pending) {
      if (now - start >= 3000) {
        missed++
        pending.delete(id)
      }
    }
    if (diagnostic && seq === 6 && !pending.size)
      return finish(samples.length ? '诊断完成 · 仅验证单端到服务器' : '全部超时，未验证服务器回显')
    if (connected && !diagnostic && now >= nextEcho) {
      send({ type:'echo', seq:++echoSeq })
      nextEcho = now + 2000
    }
    if (connected && (diagnostic ? seq < 6 : run.paired)) {
      if (send({ type:diagnostic ? 'echo' : 'ping', seq:++seq })) pending.set(seq, now)
      else missed++
    }
    measure(now)
  }
  const timer = setInterval(tick, 500)
  el('leave').onclick = () => finish('已退出房间')
  run.offline = () => { if (run.socket) drop() }
  connect()
  if (session === run) measure(started)
}

window.addEventListener('offline', () => session?.offline())
for (const mode of ['create','join','diagnose']) el(mode).onclick = () => begin(mode)
