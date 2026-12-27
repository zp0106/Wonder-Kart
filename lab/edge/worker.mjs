// Sites test adapter. Do not count a short relay test as cross-region proof.
import { family } from '../net/family.mjs'
import { edgeFamily } from './family.mjs'
import { relay } from './relay.mjs'
import gate from './gate.html'
import page from '../dist/index.html'
import script from '../dist/app.js'
import styles from '../dist/style.css'
import notices from '../dist/NOTICES.txt'

const files = new Map([
  ['/', [page, 'text/html']], ['/index.html', [page, 'text/html']],
  ['/app.js', [script, 'text/javascript']], ['/style.css', [styles, 'text/css']],
  ['/NOTICES.txt', [notices, 'text/plain']]
])
const lifetime = 43200
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
  // Same-origin form POSTs must retain Origin for the server check below.
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self' wss:; frame-ancestors 'none'; form-action 'self'; base-uri 'none'"
}
const enc = new TextEncoder()
let nextWindow = 0, attempts = 0
async function signature(pass, expires) {
  const key = await crypto.subtle.importKey('raw',enc.encode(pass),{name:'HMAC',hash:'SHA-256'},false,['sign'])
  const bytes = await crypto.subtle.sign('HMAC',key,enc.encode('R1-access.' + expires))
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('')
}
const deny = status => new Response(null, { status, headers })
const login = (status, message = '') => new Response(gate.replace('<!--MESSAGE-->', message),
  { status, headers:{...headers,'Content-Type':'text/html; charset=utf-8'} })

function upgrade(request, env, path) {
  if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return deny(426)
  const [client, server] = Object.values(new WebSocketPair())
  server.accept()
  if (path==='/family') family(server,edgeFamily(env.DB))
  else relay(server, env.DB, env.WK_PASS)
  return new Response(null, {status:101, webSocket:client})
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const pass = env.WK_PASS
    if (!pass || pass.length < 12) return deny(503)
    const now = Math.floor(Date.now() / 1000)
    const sameOrigin = request.headers.get('Origin') === url.origin
    if (url.pathname === '/enter' && request.method === 'POST') {
      if (!sameOrigin || !request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded')) return deny(403)
      if (now >= nextWindow) { attempts = 0; nextWindow = now + 60 }
      if (++attempts > 30) return login(429, '请求过多，请稍后再试')
      const length = Number(request.headers.get('Content-Length'))
      if (!length || length > 512) return deny(413)
      if (new URLSearchParams(await request.text()).get('pass') !== pass) return login(403,'口令错误，请重新输入')
      const expiry = now + lifetime
      const value = expiry + '.' + await signature(pass,expiry)
      return new Response(null, {status:303,headers:{...headers,Location:'/',
        'Set-Cookie':'__Host-wk='+value+'; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age='+lifetime}})
    }
    if (!['GET','HEAD'].includes(request.method)) return deny(405)
    const cookie = request.headers.get('Cookie')?.match(/(?:^|; *)__Host-wk=(\d{10})\.([0-9a-f]{64})(?:;|$)/)
    if (!cookie || Number(cookie[1]) <= now || cookie[2] !== await signature(pass,cookie[1])) {
      return url.pathname === '/' ? login(200) : deny(403)
    }
    if (url.pathname === '/room' || url.pathname === '/family') return sameOrigin ? upgrade(request,env,url.pathname) : deny(403)
    const file = files.get(url.pathname)
    if (!file) return deny(404)
    return new Response(request.method === 'HEAD' ? null : file[0], {headers:{...headers,'Content-Type':file[1]+'; charset=utf-8'}})
  }
}
