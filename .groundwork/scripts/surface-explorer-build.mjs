import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const exec = promisify(execFile)
const root = fileURLToPath(new URL('../..', import.meta.url))
const packagePath = 'extensions/surface-explorer'
const directory = path.join(root, packagePath)
const evidence = process.env.GROUNDWORK_EVIDENCE_DIR
assert.ok(evidence, 'Run through Groundwork to retain the rebuild and diagnostics')
const outfile = path.join(evidence, 'provider.js')
const metafile = path.join(evidence, 'metafile.json')
const results = []
const json = file => JSON.parse(readFileSync(file, 'utf8'))
const save = (name, value) => writeFileSync(path.join(evidence, name), `${JSON.stringify(value, null, 2)}\n`)

async function command(name, executable, args) {
  try {
    const { stdout, stderr } = await exec(executable, args, { cwd: root, maxBuffer: 8 * 1024 * 1024 })
    writeFileSync(path.join(evidence, `${name}.log`), stdout + stderr || 'Completed successfully.\n')
  } catch (error) {
    writeFileSync(path.join(evidence, `${name}.log`), `${error.stdout ?? ''}${error.stderr ?? ''}\n${error.message}\n`)
    throw new Error(`${name} failed; see ${name}.log`, { cause: error })
  }
}

async function check(name, run) {
  try {
    const detail = await run()
    results.push({ name, status: 'passed', detail })
    console.log(`PASS ${name}`)
    return true
  } catch (error) {
    results.push({ name, status: 'failed', error: error.message })
    console.error(`FAIL ${name}: ${error.message}`)
    return false
  }
}

const [, built] = await Promise.all([
  check('typecheck', () => command('typecheck', 'npm', ['--prefix', packagePath, 'run', 'check'])),
  check('rebuild', () => command('build', process.execPath, [
    `${packagePath}/scripts/build.mjs`, '--outfile', outfile, '--metafile', metafile,
  ])),
])

await check('public-documentation-links', async () => {
  const { stdout } = await exec('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', packagePath], { cwd: root })
  const links = []
  for (const file of new Set(stdout.split('\0').filter(file => /\.(md|tsx?)$/.test(file)))) {
    const text = readFileSync(path.join(root, file), 'utf8')
    for (const match of text.matchAll(/https?:\/\/[^\s)"'`<>]+/g)) links.push({ file, url: match[0] })
  }
  save('public-links.json', links)
  for (const { file, url } of links) {
    const parsed = new URL(url)
    if (!['github.com', 'raw.githubusercontent.com'].includes(parsed.hostname)) continue
    const [, owner, repository] = parsed.pathname.split('/')
    if (owner === 'darylcecile') assert.equal(repository, 'maestro-marketplace', `Author reference must use the public marketplace: ${file}: ${url}`)
  }
  return { links: links.length, scope: 'Static author-reference destinations; no network availability claim' }
})

if (built) {
  await check('reproducible-provider', () => {
    const rebuilt = readFileSync(outfile)
    const candidate = readFileSync(path.join(directory, 'io.github.darylcecile.maestro/provider.js'))
    assert.ok(rebuilt.equals(candidate), 'Evidence rebuild differs from the prepared package provider')
    return { sha256: createHash('sha256').update(rebuilt).digest('hex'), bytes: rebuilt.length }
  })
  await check('self-contained-bundle', () => command('bundle', process.execPath, [
    '.groundwork/scripts/browser-extension/verify-bundle.mjs', outfile, metafile,
  ]))
  await check('package-contained-inputs-and-single-react', () => {
    const packageRoot = `${realpathSync(directory)}${path.sep}`
    const inputs = Object.keys(json(metafile).inputs)
    for (const input of inputs) {
      const sourcePath = input.replace(/^source-text:/, '')
      assert.ok(realpathSync(path.resolve(directory, sourcePath)).startsWith(packageRoot), `Bundle input escapes package and installed dependencies: ${input}`)
    }
    const require = createRequire(path.join(directory, 'package.json'))
    const sdk = require.resolve('@maestro/extensions')
    const fromSDK = createRequire(sdk)
    const react = realpathSync(require.resolve('react'))
    assert.equal(realpathSync(fromSDK.resolve('react')), react, 'SDK resolves a second React')
    assert.equal(realpathSync(createRequire(fromSDK.resolve('react-reconciler')).resolve('react')), react, 'Reconciler resolves a second React')
    return { inputs: inputs.length, react }
  })
  await check('provider-exports-and-declared-surfaces', async () => {
    const provider = await import(`data:text/javascript;base64,${readFileSync(outfile).toString('base64')}`)
    assert.ok(typeof provider.instructions === 'string' && provider.instructions.length > 0)
    assert.ok(Array.isArray(provider.tools))
    assert.equal(typeof provider.runtime.rpc, 'object')
    const ui = provider.runtime.ui
    for (const method of ['render', 'dispatch', 'lifecycle', 'commit']) assert.equal(typeof ui[method], 'function', `Missing UI ${method}`)
    const manifest = json(path.join(directory, 'plugin.json')).extensions['io.github.darylcecile.maestro']
    assert.deepEqual(manifest.surfaces.map(surface => surface.id), ['explorer', 'lifecycle', 'notes'])
    const snapshots = {}
    const errors = []
    for (const { id } of manifest.surfaces) {
      const controller = new AbortController()
      const host = { signal: controller.signal, ui: { invalidate() {} }, state: { async get() { return undefined } } }
      try {
        const spec = await ui.render(id, host)
        assert.equal(spec.version, 1)
        assert.ok(spec.elements[spec.root], `Surface ${id} has no root`)
        snapshots[id] = spec
      } catch (error) {
        errors.push(`${id}: ${error.message}`)
      } finally {
        controller.abort()
      }
    }
    save('surface-snapshots.json', snapshots)
    assert.equal(errors.length, 0, errors.join('\n'))
    return { surfaces: Object.keys(snapshots), scope: 'Initial provider snapshots with a controlled host; no rendered UI or persistence claim' }
  })
}

save('build-summary.json', { results })
if (results.some(result => result.status === 'failed')) process.exitCode = 1
