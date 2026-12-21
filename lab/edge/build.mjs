import { build } from 'esbuild'
import { stat } from 'node:fs/promises'
import { resolve } from 'node:path'

if (!process.argv[2]) throw Error('Provide a separate empty output directory')
const outfile = resolve(process.argv[2], 'server/index.js')
await build({
  entryPoints: ['edge/worker.mjs'], format: 'esm', bundle: true, outfile,
  platform: 'browser', target:'es2022',
  plugins:[{ name:'embedded-static-files',setup(builder) {
    builder.onLoad({filter:/\/dist\/app\.js$/},async ({path}) => ({
      contents: await (await import('node:fs/promises')).readFile(path,'utf8'),loader:'text'
    }))
  }}],
  loader:{'.txt':'text','.html':'text','.css':'text'}
})
const size = (await stat(outfile)).size
if (size > 25_000_000) throw Error('oversize')
console.log('Worker ESM',size,'bytes')
