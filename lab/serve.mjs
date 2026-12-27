import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { attachRooms } from './net/rooms.mjs'

const types = new Map([
  ['/index.html', 'text/html'], ['/app.js', 'text/javascript'],
  ['/style.css', 'text/css'], ['/NOTICES.txt', 'text/plain']
])
const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0] || '/'
  const file = path === '/' ? '/index.html' : path
  if(/^\/wk-[A-Z0-9]{8}\.(js|mp3)$/.test(file)) types.set(file,file.endsWith('.mp3')?'audio/mpeg':'text/javascript')
  if (!types.has(file) || !['GET', 'HEAD'].includes(req.method)) {
    return res.writeHead(404).end()
  }
  try {
    const data = await readFile('dist' + file)
    res.writeHead(200, {
      'Content-Type': types.get(file) + '; charset=utf-8',
      'Content-Length': data.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer'
    }).end(data)
  } catch { res.writeHead(503).end('Run npm run build first') }
})
if (process.env.CODEX_PREVIEW_HOST) process.env.WK_ORIGIN = 'https://' + process.env.CODEX_PREVIEW_HOST
attachRooms(server)
server.listen(Number(process.env.PORT || 3000), process.env.CODEX_PREVIEW_HOST ? '0.0.0.0' : '127.0.0.1',
  () => console.log('Wonder Kart lab', server.address()))
