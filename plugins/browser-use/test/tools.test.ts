// The reviewed provider bundle, as Maestro loads it: a read-only run keeps its pictures when files cannot be kept,
// and the owner's settings decide which tools are offered (Pine's toolAllowed).
import assert from 'node:assert/strict'
import { test } from 'node:test'

const provider: any = await import(String(new URL('../io.github.darylcecile.maestro/provider.js', import.meta.url)))

/** Tool names the backend was asked to run, as sent. */
const sent: string[] = []

function host(result: object) {
  const kv = new Map()
  const browser = {
    async request(op: string, params: any) {
      if (op === 'tool') sent.push(params.name)
      if (op === 'state') return { open: true, url: 'https://a.test/', tabs: [], refused: [] }
      if (params?.name === 'browser_tabs') return { content: [{ type: 'text', text: '- 0: (current) [A](https://a.test/)' }] }
      return result
    },
  }
  return {
    state: { get: async (k: string) => kv.get(k), set: async (k: string, v: unknown) => void kv.set(k, v) },
    browser,
    artifacts: { save: async () => { throw new Error('files over 50 MB are not kept') } },
    configuration: { get: async () => ({ tools: 'all', caps: ['devtools'] }) },
  }
}
const run = (name: string, extension: object) => provider.tools.find((t: any) => t.name === name).execute({}, { extension })

test('tools are public as browser_use_*, and the backend gets the official name', async () => {
  assert.equal(provider.tools.some((t: any) => t.name === 'browser_navigate' || t.name === 'browser_click'), false)
  assert.ok(provider.tools.some((t: any) => t.name === 'browser_use_connect'))
  await run('browser_use_snapshot', host({ content: [{ type: 'text', text: 'snap' }] }))
  assert.equal(sent.at(-1), 'browser_snapshot')
})

test('a screenshot keeps its picture when its file was not kept', async () => {
  const out = await run('browser_use_take_screenshot', host({ content: [{ type: 'text', text: 'shot' }, { type: 'image', mimeType: 'image/png', data: 'AA==' }], artifacts: [{ name: 'shot.png', mimeType: 'image/png', data: 'AA==' }] }))
  assert.equal(out.resultType, 'success')
  assert.equal(out.binaryResultsForLlm?.[0]?.data, 'AA==')
  assert.match(out.textResultForLlm, /shot\.png \(image\/png\) was made but not kept: files over 50 MB are not kept/)
})

test('settings decide the offered tools', () => {
  const on = (name: string, settings: object) => provider.runtime.toolEnabled(name, settings)
  assert.equal(on('browser_use_click', {}), true)
  assert.equal(on('browser_use_hover', { tools: 'list', toolList: ['browser_use_hover'] }), true)
  assert.equal(on('browser_use_click', { block: ['browser_use_click'] }), false)
  assert.equal(on('browser_use_evaluate', {}), false)
  assert.equal(on('browser_use_evaluate', { tools: 'all' }), true)
  assert.equal(on('browser_use_start_tracing', { tools: 'all' }), false)
  assert.equal(on('browser_use_start_tracing', { tools: 'all', caps: ['devtools'] }), true)
  assert.equal(on('browser_use_cookie_list', { tools: 'all' }), false)
  assert.equal(on('browser_use_run_code_unsafe', { tools: 'all' }), false)
  assert.equal(on('browser_use_click', { block: ['browser_click'] }), false)
})

test('a PDF save fails when the host kept no copy', async () => {
  const extension = { ...host({ content: [{ type: 'text', text: 'saved' }], artifacts: [{ name: 'page.pdf', mimeType: 'application/pdf', data: 'JVBERg==' }] }), configuration: { get: async () => ({ tools: 'all', caps: ['pdf'] }) } }
  const out = await run('browser_use_pdf_save', extension)
  assert.equal(out.resultType, 'failure')
  assert.match(out.textResultForLlm, /page\.pdf \(application\/pdf\) was made but not kept: files over 50 MB are not kept/)
})

test('a saved file is named by both of its paths', async () => {
  const saved = { name: 'trace.zip', path: '/data/task/extensions/browser-use/files/.artifacts/u1/trace.zip', workerPath: '/extensions/browser-use/.artifacts/u1/trace.zip' }
  const out = await run('browser_use_stop_tracing', { ...host({ content: [{ type: 'text', text: 'Trace: [trace](/scratch/trace-1.zip)' }], artifacts: [{ name: 'trace.zip', mimeType: 'application/zip', data: 'UEsDBA==', sourcePath: '/scratch/trace-1.zip' }] }), artifacts: { save: async () => saved } })
  assert.equal(out.resultType, 'success')
  assert.doesNotMatch(out.textResultForLlm, /scratch/)
  assert.match(out.textResultForLlm, /\.artifacts\/u1\/trace\.zip \(shell: \/extensions\/browser-use\/\.artifacts\/u1\/trace\.zip\)/)
})
