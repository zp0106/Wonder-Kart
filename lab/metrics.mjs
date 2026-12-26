// Only copy and sort on demand. At 240 Hz this 1 MiB buffer holds over 18 minutes.
export class FrameStats {
  constructor() {
    this.values = new Float32Array(262144)
    this.reset()
  }

  reset() {
    this.frames = this.durationMs = this.hitches = 0
    this.liveFps = null
    this.pause()
  }

  pause() {
    this.last = null
    this.windowMs = this.windowFrames = 0
  }

  frame(now) {
    if (!Number.isFinite(now) || this.frames === this.values.length) return
    if (this.last === null) {
      this.last = now
      return
    }
    const delta = now - this.last
    if (delta <= 0) return
    this.last = now
    this.values[this.frames++] = delta
    this.durationMs += delta
    if (delta >= 100) this.hitches++
    this.windowMs += delta
    this.windowFrames++
    if (this.windowMs >= 1000) {
      this.liveFps = 1000 * this.windowFrames / this.windowMs
      this.windowMs = this.windowFrames = 0
      return this.liveFps
    }
  }

  summary() {
    const { frames, durationMs, liveFps, hitches } = this
    const sorted = this.values.slice(0, frames).sort()
    const tail = Math.ceil(frames / 100)
    let slowMs = 0
    for (let i = frames - tail; i < frames; i++) slowMs += sorted[i]
    return {
      frames, durationMs, liveFps, hitches, full: frames === this.values.length,
      avgFps: frames ? frames * 1000 / durationMs : null,
      minFps: frames ? 1000 / sorted[frames - 1] : null,
      lowFps: frames >= 100 ? tail * 1000 / slowMs : null,
      p95Ms: frames ? sorted[Math.ceil(frames * .95) - 1] : null
    }
  }
}

function environment(canvas) {
  // No raw UA, hardware identifiers, debug renderer, location, URL or network details.
  const ua = navigator.userAgent
  const device = /iPad|Tablet/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
    || (/Android/.test(ua) && !/Mobile/.test(ua)) ? '平板'
    : /iPhone|Mobile|Android/.test(ua) ? '手机' : '电脑或其他设备'
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS/iPadOS'
    : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'macOS/iPadOS'
    : /Linux/.test(ua) ? 'Linux' : '系统未知'
  const browser = ua.match(/(?:Edg(?:e|A|iOS)?|OPR|SamsungBrowser|Firefox|FxiOS)\/\d+/)?.[0]
    || ua.match(/(?:Chrome|Chromium|CriOS)\/\d+/)?.[0]
    || (/Safari/.test(ua) && ua.match(/Version\/(\d+)/) ? 'Safari/' + ua.match(/Version\/(\d+)/)[1] : '浏览器未知')
  const gl = canvas.getContext('webgl2')
  const webgl = gl && !gl.isContextLost() ? 'WebGL 2' : 'WebGL 状态未知'
  const load = performance.getEntriesByType('navigation')[0]?.loadEventEnd
  return [
    [device + '（推测）', os, browser].join(' · '),
    webgl + ' · 当前画布 ' + canvas.width + ' × ' + canvas.height + ' px',
    '页面加载 ' + (load ? Math.round(load) + ' ms' : '暂无数据')
  ]
}

const fmt = value => value === null ? '–' : value.toFixed(1)

export function createMetrics(canvas, onCarsChange, version = 'V0.0.1-R1') {
  const element = id => document.getElementById(id)
  const stats = new FrameStats()
  const panel = element('performance')
  const meter = element('meter')
  const fps = element('fps')
  let field = 0
  let cars = 1, hidden = 0, resumed = 0, blurred = 0
  let report = ''
  panel.setAttribute('aria-labelledby', 'metricsTitle')
  panel.innerHTML = `
    <form method="dialog"><button id="dismiss" aria-label="关闭">×</button></form>
    <h2 id="metricsTitle">性能检测</h2>
    <div id="reading"></div>
    <div class="metricsActions">
      <button id="copyMetrics">复制报告</button>
      <button id="exportMetrics">下载 TXT</button>
    </div>
    <textarea id="metricsText" aria-label="手动复制报告" readonly hidden></textarea>
    <p id="metricsStatus" role="status"></p>
    <div class="metricsActions">
      <select aria-label="新测试的渲染车数" id="cars">
        <option value="1">1 车</option><option value="4">4 车</option><option value="8">8 车</option>
      </select>
      <button id="runMetrics">开始新测试</button>
    </div>
    <p>只改变渲染车数。开始新测试会清空当前记录。关闭面板继续采样，建议连续测满 10 分钟。</p>
    <p>统计前台浏览器帧间隔。最低值取最慢单帧，1% Low 至少需 100 帧。数据只在本页处理。</p>`
  const pause = () => stats.pause()
  function reset() {
    stats.reset()
    hidden = resumed = blurred = 0
    fps.textContent = '–'
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hidden++
    else resumed++
    pause()
  })
  window.addEventListener('blur', () => { blurred++; pause() })

  meter.onclick = () => {
    pause()
    const s = stats.summary()
    const lines = [
      (field ? field + ' 车竞速' : cars + ' 车') + ' · ' + fmt(s.durationMs / 1000) + ' 秒 · ' + s.frames + ' 帧',
      '实时 ' + fmt(s.liveFps) + ' / 平均 ' + fmt(s.avgFps) + ' FPS',
      '最低 ' + fmt(s.minFps) + ' / 1% Low ' + fmt(s.lowFps) + ' FPS',
      'P95 ' + fmt(s.p95Ms) + ' ms · ≥100 ms 卡顿 ' + s.hitches + ' 次',
      '后台 ' + hidden + ' · 返回 ' + resumed + ' · 失焦 ' + blurred,
      ...environment(canvas)
    ]
    if (s.full) lines.unshift('已达采样上限，统计已停止')
    element('reading').textContent = lines.join('\n')
    report = ['奇趣飞车 ' + version + ' · 浏览器帧间隔', ...lines,
      '最低按单帧计算，1% Low 取最慢 1% 帧平均耗时的倒数。– 表示样本不足。',
      '弹窗与前后台切换间隙不计，设备类型由浏览器推测。请另记真机或模拟环境、构建版本和测试条件。'
    ].join('\n')
    element('cars').value = String(cars)
    element('metricsStatus').textContent = ''
    element('metricsText').hidden = true
    panel.showModal()
    panel.scrollTop = 0
  }
  // R1 uses a section. The native driving button handles Enter, leaving Space for braking.
  if (meter.tagName !== 'BUTTON') meter.onkeydown = event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      meter.click()
    }
  }
  element('runMetrics').onclick = () => {
    cars = Number(element('cars').value)
    onCarsChange(cars)
    reset()
    panel.close()
  }
  element('copyMetrics').onclick = async () => {
    try {
      await navigator.clipboard.writeText(report)
      element('metricsStatus').textContent = '报告已复制'
    } catch {
      const text = element('metricsText')
      text.value = report
      text.hidden = false
      text.focus()
      text.select()
      element('metricsStatus').textContent = '请手动复制上方文字'
    }
  }
  element('exportMetrics').onclick = () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([report], { type: 'text/plain;charset=utf-8' }))
    link.download = 'wonder-kart-' + (field || cars) + '-cars.txt'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  }

  function frame(now) {
    if (panel.open || document.hidden) return pause()
    const live = stats.frame(now)
    if (stats.frames === stats.values.length) {
      if (fps.textContent !== '已满') fps.textContent = '已满'
    } else if (live !== undefined) fps.textContent = String(Math.round(live))
  }
  function setField(count) {
    field=count
    element('cars').parentElement.hidden=!!field
    element('cars').parentElement.nextElementSibling.hidden=!!field
  }
  return { frame, pause, reset, setField }
}
