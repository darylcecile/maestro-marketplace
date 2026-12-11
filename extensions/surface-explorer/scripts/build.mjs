// Bundles the provider into one import-free ESM file.
// Options: --outfile <path> (default: the manifest's provider path) and --metafile <path>.
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { build } from 'esbuild'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const { values } = parseArgs({ options: { outfile: { type: 'string' }, metafile: { type: 'string' } } })

/** `import text from './file.tsx?source'` imports the file's exact text, so displayed source never drifts. */
const sourceText = {
  name: 'source-text',
  setup(build) {
    // Package-relative paths keep checkout locations out of the bundle's module comments.
    build.onResolve({ filter: /\?source$/ }, args => ({
      path: path.relative(root, path.resolve(args.resolveDir, args.path.slice(0, -'?source'.length))).split(path.sep).join('/'),
      namespace: 'source-text',
    }))
    build.onLoad({ filter: /.*/, namespace: 'source-text' }, async args => {
      const file = path.resolve(root, args.path)
      return { contents: await readFile(file, 'utf8'), loader: 'text', watchFiles: [file] }
    })
  },
}

const result = await build({
  absWorkingDir: root,
  entryPoints: ['src/provider.ts'],
  outfile: values.outfile ?? 'io.github.darylcecile.maestro/provider.js',
  bundle: true,
  platform: 'neutral',
  format: 'esm',
  target: 'es2024',
  jsx: 'automatic',
  loader: { '.md': 'text' },
  define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'none',
  metafile: true,
  plugins: [sourceText],
  logLevel: 'info',
})

const imports = Object.values(result.metafile.outputs).flatMap(output => output.imports)
if (imports.length) throw new Error(`Provider must not import modules: ${imports.map(entry => entry.path).join(', ')}`)
if (values.metafile) await writeFile(values.metafile, JSON.stringify(result.metafile, null, 2))
