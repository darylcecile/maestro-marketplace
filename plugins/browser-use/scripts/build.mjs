// Builds the reviewed provider: one no-import ESM file.
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'

await build({ entryPoints: ['src/provider/index.ts'], bundle: true, platform: 'neutral', format: 'esm', target: 'es2024', outfile: 'io.github.darylcecile.maestro/provider.js', legalComments: 'inline' })
const provider = readFileSync('io.github.darylcecile.maestro/provider.js', 'utf8')
if (/^\s*import\s|\bimport\s*\(/m.test(provider)) throw new Error('provider.js must not import anything')
