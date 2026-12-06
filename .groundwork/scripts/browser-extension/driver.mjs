// Drives headless Chrome via CDP to exercise the provider's in-page sources and tools.
import { spawn } from 'node:child_process'
import { readFileSync, rmSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const here = new URL('.', import.meta.url).pathname
const provider = process.argv[2] ?? 'extensions/browser/io.github.darylcecile.maestro/provider.js'
const mod = await import('data:text/javascript;base64,' + readFileSync(provider).toString('base64'))
const profile = mkdtempSync(join(tmpdir(), 'maestro-browser-verify-'))
const chrome = spawn(process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ['--headless=new', '--remote-debugging-port=9339', `--user-data-dir=${profile}`, '--window-size=1000,700', 'about:blank'], { stdio: 'ignore' })
const results = []
const check = async (name, fn) => { try { await fn(); results.push(`PASS ${name}`) } catch (e) { results.push(`FAIL ${name}: ${e.message}`) } }

try {
  let targets
  for (let i = 0; i < 50 && !targets; i++) { await new Promise(r => setTimeout(r, 200)); targets = await fetch('http://127.0.0.1:9339/json').then(r => r.json()).catch(() => null) }
  const page = targets.find(t => t.type === 'page')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise(r => ws.onopen = r)
  let id = 0; const pending = new Map(); const events = []
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) pending.get(d.id)?.(d); else events.push(d) }
  const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; pending.set(n, d => d.error ? rej(new Error(d.error.message)) : res(d.result)); ws.send(JSON.stringify({ id: n, method, params })) })
  await send('Page.enable')
  await send('Page.navigate', { url: 'file://' + here + 'fixture.html' })
  await new Promise(r => setTimeout(r, 800))
  const { frameTree } = await send('Page.getFrameTree')
  const { executionContextId: world } = await send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 'maestro' })
  const run = async (expression, contextId = world) => {
    const r = await send('Runtime.evaluate', { expression, contextId, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  const main = expr => send('Runtime.evaluate', { expression: expr, returnByValue: true }).then(r => r.result.value)

  const sent = []
  const mouseType = { mouseMove: 'mouseMoved', mouseDown: 'mousePressed', mouseUp: 'mouseReleased', mouseWheel: 'mouseWheel' }
  const vk = { Enter: 13, Tab: 9, Escape: 27, Backspace: 8, Down: 40, Up: 38, Space: 32 }
  async function dispatch(e) {
    if (e.type in mouseType) {
      // Electron native wheel deltas are inverted relative to CDP/DOM deltas; convert back.
      const wheel = e.type === 'mouseWheel' ? { deltaX: -e.deltaX, deltaY: -e.deltaY } : {}
      return send('Input.dispatchMouseEvent', { type: mouseType[e.type], x: e.x, y: e.y, button: e.button ?? 'none', clickCount: e.clickCount ?? 0, ...wheel })
    }
    const key = e.keyCode === 'Enter' ? 'Enter' : e.keyCode
    if (e.type === 'char') return send('Input.dispatchKeyEvent', { type: 'char', text: e.keyCode })
    return send('Input.dispatchKeyEvent', { type: e.type === 'keyDown' ? 'rawKeyDown' : 'keyUp', key, code: key, windowsVirtualKeyCode: vk[key] ?? key.toUpperCase().charCodeAt(0) })
  }
  const web = {
    state: async () => ({ open: true, placement: 'side', ...(await run('({url: location.href, title: document.title, viewport: {width: innerWidth, height: innerHeight}})')), loading: false, canGoBack: false, canGoForward: false }),
    open: async () => web.state(),
    evaluate: (source, arg) => run(`(${source})(${JSON.stringify(arg)})`),
    input: async events => { sent.push(...events); for (const e of events) await dispatch(e) },
    insertText: text => send('Input.insertText', { text }),
    capture: async rect => ({ type: 'image', mimeType: 'image/png', data: (await send('Page.captureScreenshot', rect ? { clip: { ...rect, scale: 1 } } : {})).data, description: 'shot' }),
  }
  const host = { surface: () => web }
  const tool = name => (input = {}) => mod.tools.find(t => t.name === name).execute(input, host)

  let snap
  await check('snapshot locators are unique and resolve', async () => {
    snap = await tool('browser_snapshot')()
    if (process.env.SHOW) console.error(JSON.stringify(snap))
    assert.ok(snap.elements.length > 10)
    for (const el of snap.elements) {
      const count = await run(`document.querySelectorAll(${JSON.stringify(el.locator)}).length`)
      assert.equal(count, 1, el.locator)
    }
    const locs = snap.elements.map(e => e.locator)
    assert.equal(new Set(locs).size, locs.length, 'duplicate locators')
    const by = n => snap.elements.find(e => e.name === n)
    assert.equal(by('Save').locator, '#save')
    assert.equal(by('Cancel').locator, 'button[data-testid="cancel"]')
    const email = snap.elements.find(e => e.name === 'Email address' && e.role === 'textbox')
    assert.equal(email.locator, '#email')
    assert.equal(email.value, 'old@x.test')
    assert.equal(by('Agree').checked, true)
    assert.equal(snap.elements.find(e => e.locator.includes('pw')).value, '••••')
    assert.equal(snap.elements.filter(e => e.name === 'Dup').length, 4)
    assert.ok(snap.offscreen >= 1, 'far button counted offscreen')
    assert.ok(!locs.includes('#far'))
  })

  await check('click via locator dispatches trusted click on the duplicate', async () => {
    const dup = snap.elements.filter(e => e.name === 'Dup')[3]
    await tool('browser_click')({ locator: dup.locator })
    await tool('browser_click')({ locator: '#save' })
    assert.deepEqual(await main('log.splice(0)'), ['click:Dup', 'click:Save'])
  })

  await check('click on covered element fails clearly', async () => {
    await assert.rejects(tool('browser_click')({ locator: '#hidden-btn' }), /covered by #shield/)
    await assert.rejects(tool('browser_click')({ locator: '#nope' }), /No element matches/)
    await assert.rejects(tool('browser_click')({ locator: '###' }), /Invalid locator/)
  })

  await check('type clear+submit replaces value and submits via Enter', async () => {
    sent.length = 0
    await tool('browser_type')({ locator: '#email', text: 'new@x.test', clear: true, submit: true })
    assert.equal(await run('document.getElementById("email").value'), 'new@x.test')
    const log = await main('log.splice(0)')
    assert.ok(log.includes('submit:new@x.test'), JSON.stringify(log))
    assert.deepEqual(sent.map(e => e.type), ['mouseMove', 'mouseDown', 'mouseUp', 'keyDown', 'char', 'keyUp'])
  })

  await check('press Tab moves focus; ArrowDown maps to Electron Down', async () => {
    sent.length = 0
    await run('document.getElementById("email").focus()')
    await tool('browser_press')({ key: 'Tab' })
    await main('log.splice(0)')
    assert.equal((await tool('browser_snapshot')()).focused, 'input[name="q"]')
    await tool('browser_press')({ key: 'ArrowDown' })
    await tool('browser_press')({ key: 'a', modifiers: ['meta'] })
    assert.deepEqual(sent.map(e => `${e.type}:${JSON.stringify(e.keyCode)}`), ['keyDown:"Tab"', 'keyUp:"Tab"', 'keyDown:"Down"', 'keyUp:"Down"', 'keyDown:"a"', 'keyUp:"a"'])
    await main('log.splice(0)')
  })

  await check('scroll down moves the page; snapshot then shows #far', async () => {
    await run('scrollTo(0,0)')
    await tool('browser_scroll')({ deltaY: 3000 })
    await new Promise(r => setTimeout(r, 400))
    const y = await run('scrollY')
    assert.ok(y > 500, `scrollY=${y}`)
    assert.ok((await tool('browser_snapshot')()).elements.some(e => e.locator === '#far'))
  })

  await check('screenshot of a locator returns SDK image shape', async () => {
    const shot = await tool('browser_screenshot')({ locator: '#save' })
    assert.equal(shot.resultType, 'success')
    assert.equal(shot.binaryResultsForLlm[0].mimeType, 'image/png')
    assert.ok(shot.binaryResultsForLlm[0].data.length > 100)
  })

  const picker = mod.surfaces.browser.picker
  const overlayCount = () => run('document.querySelectorAll("body > *, html > *").length')
  const startPick = () => run(`(${picker})()`)
  const mouse = (type, x, y, button = 'none') => send('Input.dispatchMouseEvent', { type, x, y, button, clickCount: type === 'mouseMoved' ? 0 : 1 })
  await run('scrollTo(0,0)')
  const baseline = await overlayCount()

  await check('pick element: click selects, page gets no click, overlay removed', async () => {
    const center = await run('(() => { const r = document.getElementById("save").getBoundingClientRect(); return [r.x + r.width/2, r.y + r.height/2] })()')
    const pick = startPick()
    await new Promise(r => setTimeout(r, 100))
    await mouse('mouseMoved', ...center)
    assert.equal(await run('[...document.documentElement.children].filter(e => e.style?.zIndex === "2147483647" && e.style.display === "block").length'), 1, 'hover box shown')
    await mouse('mousePressed', ...center, 'left'); await mouse('mouseReleased', ...center, 'left')
    const sel = await pick
    assert.equal(sel.kind, 'element'); assert.equal(sel.locator, '#save'); assert.equal(sel.role, 'button'); assert.equal(sel.name, 'Save')
    assert.equal(sel.attributes.id, 'save')
    await new Promise(r => setTimeout(r, 50))
    assert.deepEqual(await main('log.splice(0)'), [])
    assert.equal(await overlayCount(), baseline)
    assert.equal(await run('typeof globalThis.__maestroPickCancel'), 'undefined')
    const label = mod.surfaces.browser.describePick(sel, { url: 'http://localhost:5173/settings?x=1', title: 'Fixture' })
    assert.equal(label, 'button "Save" (#save) on localhost:5173/settings')
    results.push('  label: ' + label)
  })

  await check('pick area: drag returns area rect', async () => {
    const pick = startPick()
    await new Promise(r => setTimeout(r, 100))
    await mouse('mouseMoved', 50, 50); await mouse('mousePressed', 50, 50, 'left')
    await mouse('mouseMoved', 150, 120, 'left'); await mouse('mouseMoved', 250, 200, 'left')
    await mouse('mouseReleased', 250, 200, 'left')
    const sel = await pick
    assert.deepEqual(sel, { kind: 'area', rect: { x: 50, y: 50, width: 200, height: 150 } })
    assert.equal(await overlayCount(), baseline)
    const label = mod.surfaces.browser.describePick(sel, { url: 'https://example.com/', title: '' })
    assert.equal(label, 'area 200x150 at (50, 50) on example.com')
    results.push('  label: ' + label)
  })

  await check('pick Escape resolves null', async () => {
    const pick = startPick()
    await new Promise(r => setTimeout(r, 100))
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    assert.equal(await pick, null)
    assert.deepEqual(await main('log.splice(0)'), [], 'page saw no keydown')
    assert.equal(await overlayCount(), baseline)
  })

  await check('__maestroPickCancel resolves null and cleans up; listeners restored', async () => {
    const pick = startPick()
    await new Promise(r => setTimeout(r, 100))
    await run('globalThis.__maestroPickCancel()')
    assert.equal(await pick, null)
    assert.equal(await overlayCount(), baseline)
    await tool('browser_click')({ locator: '#save' })
    assert.deepEqual(await main('log.splice(0)'), ['click:Save'])
  })

  await check('page JS globals are not visible to isolated world', async () => {
    assert.equal(await run('typeof window.log'), 'undefined')
  })
  ws.close()
} finally {
  chrome.kill()
  await new Promise(r => setTimeout(r, 500))
  rmSync(profile, { recursive: true, force: true })
}
console.log(results.join('\n'))
const evidence = process.env.GROUNDWORK_EVIDENCE_DIR
if (evidence) writeFileSync(join(evidence, 'browser-extension.log'), results.join('\n') + '\n')
process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0
