import { build } from 'esbuild'
import { mkdir, readFile, copyFile, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'

await mkdir('dist', { recursive: true })
await build({
  entryPoints: ['entry.mjs'], loader: {'.html': 'text', '.mp3': 'dataurl'}, bundle: true, minify: true, outfile: 'dist/app.js',
  target: 'es2020', legalComments: 'inline',
  banner: { js: '/*! See NOTICES.txt for third-party terms. */' }
})
const notices = []
for (const id of ['three', 'cannon-es', 'ws', 'esbuild']) {
  const base = 'node_modules/' + id + '/'
  const { version } = JSON.parse(await readFile(base + 'package.json'))
  notices.push(id + ' ' + version + '\n' + await readFile(base + (id === 'esbuild' ? 'LICENSE.md' : 'LICENSE'), 'utf8'))
}
await writeFile('dist/NOTICES.txt', notices.join('\n'))
await copyFile('index.html', 'dist/index.html')
const styles = await Promise.all(['style.css','metrics.css','link.css','game.css'].map(path => readFile(path,'utf8')))
await writeFile('dist/style.css', styles.join('\n'))
for (const f of ['index.html', 'style.css', 'app.js', 'NOTICES.txt']) {
  const bytes = await readFile('dist/' + f)
  if (bytes.length > 25_000_000) throw Error('Oversize: ' + f)
  console.log(f, bytes.length, 'bytes, gzip', gzipSync(bytes).length, 'sha256', createHash('sha256').update(bytes).digest('hex'))
}
