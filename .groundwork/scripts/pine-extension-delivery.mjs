import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const root = fileURLToPath(new URL('../..', import.meta.url))
const namespace = 'io.github.darylcecile.maestro'
const providerPath = `${namespace}/provider.js`
const { values } = parseArgs({ options: {
  config: { type: 'string' },
  'working-tree': { type: 'boolean' },
  revision: { type: 'string' },
  output: { type: 'string' },
  package: { type: 'string', multiple: true },
  'export-fixture': { type: 'boolean' },
} })
const metadataPath = path.resolve(root, values.config ?? '.groundwork/config/pine-extensions.json')
const metadata = JSON.parse(readFileSync(metadataPath, 'utf8'))

function git(args) {
  return execFileSync('git', args, { cwd: root, maxBuffer: 64 * 1024 * 1024 })
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex')
}

function packageFiles(directory, revision) {
  const files = new Map()
  if (revision) {
    const entries = git(['ls-tree', '-rz', '--full-tree', revision, '--', directory]).toString('utf8').split('\0').filter(Boolean)
    for (const entry of entries) {
      const match = /^(100644|100755) blob ([a-f0-9]{40})\t(.+)$/.exec(entry)
      if (!match) throw new Error(`Unsupported Git entry: ${entry}`)
      files.set(match[3].slice(directory.length + 1), git(['cat-file', 'blob', match[2]]))
    }
    return files
  }

  const names = git(['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', directory]).toString('utf8').split('\0').filter(Boolean)
  for (const name of new Set(names)) {
    const absolute = path.join(root, name)
    const stat = lstatSync(absolute, { throwIfNoEntry: false })
    if (!stat) continue // A tracked deletion is absent from the prospective package.
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`Package must contain regular files: ${name}`)
    files.set(name.slice(directory.length + 1), readFileSync(absolute))
  }
  return files
}

function requiredFile(files, name) {
  const normalized = name.replace(/^\.\//, '')
  if (normalized.includes('\\') || normalized.includes(':') || normalized.split('/').some(part => !part || part === '.' || part === '..')) {
    throw new Error(`Invalid package resource: ${name}`)
  }
  const bytes = files.get(normalized)
  if (!bytes?.length) throw new Error(`Missing or empty distributable file: ${normalized}`)
  return bytes
}

function inspectPackage(item, revision) {
  const directory = item.path
  const files = packageFiles(directory, revision)
  for (const name of files.keys()) {
    if (name.split('/').includes('__pycache__') || name.endsWith('.pyc')) throw new Error(`Exclude generated Python cache before preparing the package: ${name}`)
  }
  const manifest = JSON.parse(requiredFile(files, 'plugin.json').toString('utf8'))
  const manifestName = item.manifestName ?? item.id
  if (manifest.name !== manifestName) throw new Error(`plugin.json name must be ${manifestName}`)
  for (const field of ['version', 'license']) {
    if (typeof manifest[field] !== 'string' || !manifest[field].trim()) throw new Error(`plugin.json needs ${field}`)
  }
  if (!manifest.author?.name) throw new Error('plugin.json needs author.name')
  const extension = manifest.extensions?.[namespace]
  if (extension?.apiVersion !== item.apiVersion || extension.provider !== `./${providerPath}`) throw new Error(`Missing v${item.apiVersion} Maestro provider declaration`)
  if (item.apiVersion === 3) {
    if (Object.hasOwn(extension, 'renderer')) throw new Error('V3 uses host-rendered surfaces and cannot declare a package renderer')
    if (!Array.isArray(extension.surfaces) || !extension.surfaces.length) throw new Error('V3 UI packages must declare named surfaces')
  }
  const provider = requiredFile(files, providerPath)
  requiredFile(files, 'README.md')
  if (item.pineDerived) {
    const license = requiredFile(files, 'LICENSE-PINE').toString('utf8')
    if (!license.includes('Copyright (c) 2026 Paul Henschel') || !license.includes('Permission is hereby granted')) {
      throw new Error('LICENSE-PINE must retain the upstream MIT notice')
    }
    const notices = ['UPSTREAM.md', 'THIRD_PARTY_NOTICES.md'].map(name => files.get(name)?.toString('utf8') ?? '').join('\n')
    if (!notices.includes(metadata.upstream.revision)) throw new Error('Package provenance must identify the audited Pine commit')
  } else {
    requiredFile(files, 'LICENSE')
  }
  if (item.id === 'browser-use') requiredFile(files, 'LICENSE-PLAYWRIGHT-MCP')
  if (extension.renderer) {
    requiredFile(files, extension.renderer.entry)
    for (const style of extension.renderer.styles ?? []) requiredFile(files, style)
    for (const frame of extension.renderer.frames ?? []) requiredFile(files, frame.entry)
  }

  const digests = [...files].map(([name, bytes]) => ({ path: name, sha256: sha256(bytes), bytes: bytes.length }))
    .sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
  const totalBytes = digests.reduce((total, file) => total + file.bytes, 0)
  // Match Maestro's marketplace downloader; a valid bundle must also be installable.
  if (digests.length > 1000 || totalBytes > 50 * 1024 * 1024 || digests.some(file => file.bytes > 10 * 1024 * 1024)) {
    throw new Error('Package exceeds Maestro download limits (1000 files, 50 MiB total, 10 MiB per file)')
  }
  if (new Set(digests.map(file => file.path.toLowerCase())).size !== digests.length) throw new Error('Package contains case-conflicting paths')
  const packageHash = createHash('sha256')
  for (const file of digests) packageHash.update(`${file.path}\0${file.sha256}\n`)
  const pin = { id: item.id, repository: metadata.repository, path: directory, apiVersion: extension.apiVersion, version: manifest.version,
    providerSha256: sha256(provider), packageSha256: packageHash.digest('hex'), files: digests }
  const entry = { id: item.id, kind: 'extension', name: item.name ?? item.id, description: item.description,
    author: manifest.author.name, version: manifest.version, license: manifest.license, tags: item.tags,
    audits: [], compatibility: item.compatibility }
  if (revision) {
    entry.homepage = `${metadata.repository}/tree/${revision}/${directory}`
    entry.source = { repository: metadata.repository, path: directory, revision }
  }
  return { pin, entry, files }
}

function exportFixture({ pin, entry, files }, output) {
  const directory = path.join(output, 'packages', pin.id)
  mkdirSync(path.dirname(directory), { recursive: true })
  mkdirSync(directory) // Never merge with an earlier fixture's mutable files.
  for (const [name, bytes] of files) {
    const destination = path.join(directory, name)
    mkdirSync(path.dirname(destination), { recursive: true })
    const mode = lstatSync(path.join(root, pin.path, name)).mode & 0o777
    writeFileSync(destination, bytes, { flag: 'wx', mode })
  }
  return { id: pin.id, directory, entry,
    source: { repository: pin.repository, path: pin.path },
    integrity: pin.packageSha256 }
}

function main() {
  if (Boolean(values['working-tree']) === Boolean(values.revision)) {
    throw new Error('Choose --working-tree or --revision <full 40-character commit SHA>. Neither mode commits or publishes.')
  }
  if (!values['working-tree'] && (values.package || values['export-fixture'])) throw new Error('Package selection and fixture export are only available with --working-tree.')
  const selectedIds = new Set(values.package ?? metadata.items.map(item => item.id))
  for (const id of selectedIds) {
    if (!metadata.items.some(item => item.id === id)) throw new Error(`Unknown package: ${id}`)
  }
  const revision = values.revision?.toLowerCase()
  if (revision) {
    if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error('--revision must be a full commit SHA')
    if (git(['cat-file', '-t', revision]).toString('utf8').trim() !== 'commit') throw new Error('--revision must name a local commit')
  }
  const packages = []
  const entries = []
  const inspected = []
  const errors = []
  for (const item of metadata.items.filter(item => selectedIds.has(item.id))) {
    try {
      const result = inspectPackage(item, revision)
      packages.push(result.pin)
      entries.push(result.entry)
      inspected.push(result)
    } catch (error) {
      errors.push(`${item.id}: ${error.message}`)
    }
  }
  const output = path.resolve(values.output ?? process.env.GROUNDWORK_EVIDENCE_DIR ?? path.join(root, '.groundwork/tmp/pine-delivery'))
  mkdirSync(output, { recursive: true })
  const report = { source: 'working-tree', packages, errors }
  if (revision) Object.assign(report, { source: 'commit', revision })
  else report.baseRevision = git(['rev-parse', 'HEAD']).toString('utf8').trim()
  writeFileSync(path.join(output, 'package-pins.json'), `${JSON.stringify(report, null, 2)}\n`)
  if (errors.length) throw new Error(errors.join('\n'))
  if (values['export-fixture']) {
    const packages = inspected.map(result => exportFixture(result, output))
    writeFileSync(path.join(output, 'fixture-packages.json'), `${JSON.stringify({ source: 'uncommitted-source-fixture', baseRevision: report.baseRevision, packages }, null, 2)}\n`)
  }
  if (revision) {
    const catalog = JSON.parse(readFileSync(path.join(root, 'catalog.json'), 'utf8'))
    const ids = new Set(entries.map(entry => entry.id))
    catalog.items = [...catalog.items.filter(item => !ids.has(item.id)), ...entries]
    catalog.updatedAt = new Date().toISOString()
    writeFileSync(path.join(output, 'catalog-candidate.json'), `${JSON.stringify(catalog, null, 2)}\n`)
  }
  for (const pin of packages) console.log(`${pin.id}: ${pin.files.length} files; provider ${pin.providerSha256}; package ${pin.packageSha256}`)
  console.log(`Prepared ${output}. Public availability and Maestro installation have not been verified.`)
}

try {
  main()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
