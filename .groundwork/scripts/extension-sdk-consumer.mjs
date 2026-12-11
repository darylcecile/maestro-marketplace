import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../..', import.meta.url))
const evidence = process.env.GROUNDWORK_EVIDENCE_DIR
assert.ok(evidence, 'Run this check through Groundwork to retain the clean consumer and evidence')
const consumer = path.join(evidence, 'consumer')
mkdirSync(consumer)
const json = file => JSON.parse(readFileSync(file, 'utf8'))
const designer = json(path.join(root, 'plugins/designer/package.json')).devDependencies
const browser = json(path.join(root, 'extensions/browser/package.json')).devDependencies
const archive = path.join(root, 'sdk/maestro-extensions-0.1.0.tgz')
const archiveHash = createHash('sha256').update(readFileSync(archive)).digest('hex')
copyFileSync(archive, path.join(consumer, 'sdk.tgz'))
writeFileSync(path.join(consumer, 'package.json'), JSON.stringify({
  name: 'maestro-sdk-clean-consumer', private: true, type: 'module',
  dependencies: { '@maestro/extensions': 'file:./sdk.tgz', react: designer.react },
  devDependencies: { '@types/react': designer['@types/react'], typescript: designer.typescript, esbuild: browser.esbuild },
}, null, 2))
const run = (command, args) => {
  console.log(`$ ${command} ${args.join(' ')}`)
  execFileSync(command, args, { cwd: consumer, stdio: 'inherit' })
}
run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund'])
run('npm', ['ls', 'react', 'react-reconciler', '@maestro/extensions', '--all'])
writeFileSync(path.join(consumer, 'surface.tsx'), `
import { useState } from 'react';
import { Action, Stack, Text, defineSurfaces } from '@maestro/extensions';
function Counter() {
  const [count, setCount] = useState(0);
  return <Stack><Text>Count {count}</Text><Action label="Increment" onAction={() => setCount(value => value + 1)} /></Stack>;
}
export const ui = defineSurfaces({ default: Counter });
`)
writeFileSync(path.join(consumer, 'types.ts'), `
import type { ExtensionRuntime, SurfaceUI } from '@maestro/extensions';
import { ui } from './surface.js';
export const typedUI: SurfaceUI = ui;
export const runtime: ExtensionRuntime = { ui, rpc: {} };
`)
run('npm', ['exec', '--no', '--', 'tsc', '--strict', '--noEmit', '--target', 'es2024', '--module', 'nodenext', '--moduleResolution', 'nodenext', '--jsx', 'react-jsx', 'types.ts', 'surface.tsx'])

const require = createRequire(path.join(consumer, 'package.json'))
const sdkEntry = require.resolve('@maestro/extensions')
assert.ok(sdkEntry.startsWith(path.join(consumer, 'node_modules/@maestro/extensions/')))
const react = realpathSync(require.resolve('react'))
assert.equal(realpathSync(createRequire(sdkEntry).resolve('react')), react)
assert.equal(realpathSync(createRequire(require.resolve('react-reconciler')).resolve('react')), react)
const sdk = json(path.join(consumer, 'node_modules/@maestro/extensions/package.json'))
assert.ok(readFileSync(path.resolve(path.dirname(sdkEntry), '..', sdk.exports['.'].types)).length > 0)
const outfile = path.join(consumer, 'bundle.mjs')
const { metafile } = await require('esbuild').build({
  absWorkingDir: consumer, entryPoints: ['surface.tsx'], outfile,
  bundle: true, platform: 'neutral', format: 'esm', target: 'es2024', jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' }, metafile: true,
})
for (const input of Object.keys(metafile.inputs)) {
  assert.ok(realpathSync(path.resolve(consumer, input)).startsWith(`${realpathSync(consumer)}${path.sep}`), `Input escapes clean consumer: ${input}`)
}
for (const output of Object.values(metafile.outputs)) assert.equal(output.imports.length, 0, 'Bundle retains external imports')
writeFileSync(path.join(evidence, 'bundle-meta.json'), `${JSON.stringify(metafile, null, 2)}\n`)
const loadBundle = file => import(`data:text/javascript;base64,${readFileSync(file).toString('base64')}`)
const host = () => ({ signal: new AbortController().signal, ui: { invalidate() {} } })
const { ui } = await loadBundle(outfile)
const consumerHost = host()
let spec = await ui.render('default', consumerHost)
const text = value => Object.values(value.elements).find(element => element.type === 'Text').props.text
assert.equal(text(spec), 'Count 0')
ui.commit('default', spec, consumerHost)
const action = Object.entries(spec.elements).find(([, element]) => element.type === 'Action')
await ui.dispatch('default', { type: 'action', elementId: action[0], actionId: action[1].props.id }, consumerHost)
spec = await ui.render('default', consumerHost)
assert.equal(text(spec), 'Count 1')
await ui.lifecycle('default', { type: 'disposed' }, consumerHost)
console.log('PASS clean tarball exports, strict TypeScript/TSX declarations, single React, self-contained data-URL bundle and state update')

const providers = []
for (const [directory, surfaceId, type, props] of [
  ['plugins/designer', 'default', 'Designer', { protocol: 1 }],
  ['extensions/browser', 'browser', 'WebView', { resourceId: 'browser' }],
]) {
  const file = path.join(root, directory, 'io.github.darylcecile.maestro/provider.js')
  const { runtime } = await loadBundle(file)
  const providerHost = host()
  const rendered = await runtime.ui.render(surfaceId, providerHost)
  assert.equal(rendered.version, 1)
  assert.equal(Object.keys(rendered.elements).length, 1)
  assert.equal(rendered.elements[rendered.root].type, type)
  assert.deepEqual(rendered.elements[rendered.root].props, props)
  await runtime.ui.lifecycle(surfaceId, { type: 'disposed' }, providerHost)
  providers.push({ directory, sha256: createHash('sha256').update(readFileSync(file)).digest('hex'), rendered })
  console.log(`PASS ${directory}: exact provider data-URL import and ${type} render`)
}
writeFileSync(path.join(evidence, 'sdk-consumer.json'), `${JSON.stringify({ archiveHash, sdkEntry, react, providers }, null, 2)}\n`)
