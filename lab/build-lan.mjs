import {build} from 'esbuild'
import {mkdir,copyFile,cp,writeFile,readdir} from 'node:fs/promises'
import {resolve} from 'node:path'
const output=resolve(process.argv[2] || 'lan-dist')
await mkdir(output,{recursive:true})
if((await readdir(output)).length) throw Error('LAN output must be an empty directory')
// CommonJS bundle retains built-ins. Keep existing ws package external with its
// license and only runtime/node exports, avoiding browser/Node package duplication.
await build({entryPoints:['lan-start.mjs'],outfile:output+'/host.cjs',bundle:true,platform:'node',
  format:'cjs',target:'node22',minify:true,legalComments:'inline',external:['ws']})
await cp('node_modules/ws',output+'/node_modules/ws',{recursive:true})
await mkdir(output+'/dist',{recursive:true})
for(const f of await readdir('dist')) if(/^(index\.html|app\.js|style\.css|NOTICES\.txt|wk-[A-Z0-9]{8}\.(js|mp3))$/.test(f))
 await copyFile('dist/'+f,output+'/dist/'+f)
await copyFile('vendor/QR-LICENSE.txt',output+'/QR-LICENSE.txt')
await copyFile('START-WINDOWS.cmd',output+'/START-WINDOWS.cmd')
await copyFile('LAN-README.txt',output+'/说明.txt')
console.log('LAN package ready:',output)
