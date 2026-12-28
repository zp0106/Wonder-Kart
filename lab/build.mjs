import { build } from 'esbuild'
import { rm, readdir, mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'

const hash=b=>createHash('sha256').update(b).digest('hex')
const endpoint=process.env.WK_FAMILY_URL||''
if(endpoint) {
  const u=new URL(endpoint)
  const local=['127.0.0.1','localhost','[::1]'].includes(u.hostname)
  if(!['wss:',...(local?['ws:']:[])].includes(u.protocol) || u.href!==endpoint ||
    u.username || u.password || u.search || u.hash || u.pathname!=='/family')
    throw Error('Expected a WSS endpoint ending in /family with no credentials or query')
}
const single=process.argv.includes('--standalone')
const compiled=await build({
  entryPoints:['entry.mjs'], loader:{'.html':'text','.mp3':single?'dataurl':'file'},
  write:false, outdir:'dist', entryNames:'app', assetNames:'wk-[hash]', chunkNames:'wk-[hash]',
  splitting:!single, format:single?'iife':'esm', bundle:true, minify:true, target:'es2020',
  legalComments:'inline', banner:{js:'/*! See NOTICES.txt for third-party terms. */'}
})
const files=new Map(compiled.outputFiles.map(f=>[basename(f.path),f.contents]))
const notices=['Ukulele Forest (forest_loop.ogg) — StarNinjas, CC0 1.0 https://opengameart.org/content/ukulele-forest-beginning-loop-and-end (MP3 conversion)']
for(const id of ['three','cannon-es','ws','esbuild']){
  const base='node_modules/'+id+'/'
  const {version}=JSON.parse(await readFile(base+'package.json'))
  notices.push(id+' '+version+'\n'+await readFile(base+(id==='esbuild'?'LICENSE.md':'LICENSE'),'utf8'))
}
notices.push('peerjs 1.5.5 (MIT)\n'+await readFile('vendor/PEERJS-LICENSE','utf8'))
notices.push('Village of Snow — Chris Murphy (zesona), CC0 1.0, https://opengameart.org/content/village-of-snow · https://creativecommons.org/publicdomain/zero/1.0/')
notices.push('Desert Loop — iamoneabe (CC0 1.0 / Public Domain)\nhttps://opengameart.org/content/desert-loop\nhttps://creativecommons.org/publicdomain/zero/1.0/\nOriginal MP3 SHA-256: 4f9eb7c844e494e88b6e69b5c406016ac5f99efd09f7e367734a381e0fee1ae3\nAdaptation: 64-second loop with cyclic decoder padding, gain -2 dB, MP3 96 kbps. No changes to composition.')
const css=(await Promise.all(['style.css','metrics.css','link.css','game.css','festival.css','store.css'].map(p=>readFile(p,'utf8')))).join('\n')
const html=(await readFile('index.html','utf8')).replace('name="wk-family" content=""','name="wk-family" content="'+endpoint+'"')
if(single) {
  const source=Buffer.from(files.get('app.js')).toString().replace(/<\/script/gi,'<\\/script')
  const standalone=html.replace('<link rel="stylesheet" href="./style.css">',()=>'<style>'+css+'</style>')
    .replace('<script type="module" src="./app.js"></script>','')
    .replace('<link rel="license" href="./NOTICES.txt">','')
    .replace(/<link rel="(?:manifest|apple-touch-icon|icon)"[^>]*>/g,'')
    .replace('</body>',()=>'<script>'+source+'</script><!--'+notices.join('\n').replaceAll('--','- -')+'--></body>')
  if(Buffer.byteLength(standalone)>25_000_000) throw Error('Oversize')
  await writeFile(process.argv[process.argv.indexOf('--standalone')+1],standalone,{flag:'wx'})
} else {
  files.set('style.css',Buffer.from(css))
  for(const name of ['manifest.webmanifest','kart-icon-192.png','kart-icon-512.png'])files.set(name,await readFile(name))
  const peer=await readFile('vendor/peerjs.min.js')
  const verified=await readFile('net/verified-link.mjs')
  const gate=await readFile('family-gate.mjs','utf8')
  files.set('family-peer.js',peer)
  files.set('verified-link.js',verified)
  files.set('family-gate.js',Buffer.from(gate.replace('./verified-link.js','./verified-link.js?v='+hash(verified).slice(0,12))))
  const gateHTML=(await readFile('family-connect.html','utf8')).replace('./family-peer.js','./family-peer.js?v='+hash(peer).slice(0,12)).replace('./family-gate.js','./family-gate.js?v='+hash(files.get('family-gate.js')).slice(0,12))
  files.set('family-connect.html',Buffer.from(gateHTML))
  files.set('NOTICES.txt',Buffer.from(notices.join('\n')))
  files.set('index.html',Buffer.from(html.replace(/\.\/(app\.js|style\.css)"/g,
    (_,key)=>'./'+key+'?v='+hash(files.get(key)).slice(0,12)+'"')))
  await mkdir('dist',{recursive:true})
  for(const f of await readdir('dist')) if(/^wk-[A-Z0-9]{8}\.(js|mp3)$/.test(f) && !files.has(f)) await rm('dist/'+f)
  for(const [f,b] of files){
    if(b.length>25_000_000) throw Error('Oversize: '+f)
    await writeFile('dist/'+f,b)
    console.log(f,b.length,'bytes, gzip',gzipSync(b).length,'sha256',hash(b))
  }
}
