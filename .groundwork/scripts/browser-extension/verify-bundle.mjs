import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const [provider, metadata] = process.argv.slice(2)
const meta = JSON.parse(readFileSync(metadata, 'utf8'))
assert.equal(Object.keys(meta.outputs).length, 1, 'Expected one self-contained provider')
for (const output of Object.values(meta.outputs)) {
  assert.equal(output.imports.length, 0, 'Provider retains external imports')
}
const module = await import(`data:text/javascript;base64,${readFileSync(provider).toString('base64')}`)
assert.equal(typeof module.runtime.ui.render, 'function')
console.log('PASS provider metadata has no external imports and exact bytes load as data-URL ESM')
