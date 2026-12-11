import type { BrowserRuntime, Host, InputEvent, Modifier, PickSelection, PluginTool, WebSurfaceProvider } from './host-api'
import { pageSource, pickerSource, type PageMethod } from './page'

export const instructions = `This task's embedded browser is where the user reviews your work and gives feedback. It is not a harness for your own testing or QA.
Use browser_open to show the user what they should review, such as the page you changed.
When the user picks an element or area, it arrives as a chat attachment with a screenshot and a label containing its locator. Use browser_snapshot or browser_screenshot with that locator to see what they are referring to.
You can fully control the browser when the user asks you to act in it, for example to demonstrate something, or to bring a page to the state they need to see. Do not use it on your own initiative to test your work. Act on locators from a snapshot or pick rather than inventing selectors. Only http:, https: and about:blank URLs can be opened; navigation failures are in the state's error field.`

type Point = { x: number; y: number }

const MODIFIERS = ['shift', 'control', 'alt', 'meta']
// Electron accelerator names differ from DOM key names for these keys.
const KEY_ALIASES: Record<string, string> = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', ' ': 'Space', Esc: 'Escape', Return: 'Enter' }

const schema = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties, required, additionalProperties: false })
const locatorParam = { type: 'string', minLength: 1, description: 'Locator from browser_snapshot or a user pick.' }
const coordinate = { type: 'number', minimum: 0, description: 'CSS pixels from the viewport top-left.' }

const surface = (host: Host) => host.surface('browser')

async function inPage<T>(host: Host, method: PageMethod, arg?: unknown): Promise<T> {
  const result = await surface(host).evaluate(pageSource(method), arg)
  if (result && typeof result === 'object' && 'error' in result) throw new Error(String(result.error))
  return result as T
}

async function viewportCenter(host: Host): Promise<Point> {
  const { viewport } = await surface(host).state()
  return { x: Math.round(viewport.width / 2), y: Math.round(viewport.height / 2) }
}

async function target(host: Host, input: { locator?: string; x?: number; y?: number }): Promise<Point> {
  if (input.locator) return inPage<Point>(host, 'point', input.locator)
  if (typeof input.x === 'number' && typeof input.y === 'number') return { x: input.x, y: input.y }
  throw new Error('Provide a locator, or both x and y.')
}

async function click(host: Host, { x, y }: Point) {
  await surface(host).input([
    { type: 'mouseMove', x, y },
    { type: 'mouseDown', x, y, button: 'left', clickCount: 1 },
    { type: 'mouseUp', x, y, button: 'left', clickCount: 1 },
  ])
}

function keyEvents(key: string, modifiers: Modifier[] = []): InputEvent[] {
  if (!key) throw new Error('key must not be empty.')
  const keyCode = KEY_ALIASES[key] ?? key
  const text = keyCode === 'Enter' ? '\r' : [...key].length === 1 ? key : null
  const printable = text !== null && modifiers.every(modifier => modifier === 'shift')
  return [
    { type: 'keyDown', keyCode, modifiers },
    ...(printable ? [{ type: 'char' as const, keyCode: text, modifiers }] : []),
    { type: 'keyUp', keyCode, modifiers },
  ]
}

async function navigate(host: Host, input: { url?: string; action?: 'back' | 'forward' | 'reload' }) {
  const web = surface(host)
  if (input.url && input.action) throw new Error('Provide either url or action, not both.')
  if (input.url) return web.navigate(input.url)
  if (input.action === 'back') return web.back()
  if (input.action === 'forward') return web.forward()
  if (input.action === 'reload') return web.reload()
  throw new Error('Provide a url or an action.')
}

async function type(host: Host, input: { text: string; locator?: string; clear?: boolean; submit?: boolean }) {
  if (input.locator) await click(host, await target(host, input))
  if (input.locator && input.clear) await inPage(host, 'select', input.locator)
  if (input.text) await surface(host).insertText(input.text)
  if (input.submit) await surface(host).input(keyEvents('Enter'))
  return surface(host).state()
}

async function scroll(host: Host, input: { deltaY?: number; deltaX?: number; locator?: string }) {
  const { x, y } = input.locator ? await inPage<Point>(host, 'point', input.locator) : await viewportCenter(host)
  // Native wheel deltas are inverted relative to DOM WheelEvent deltas (positive native deltaY scrolls up).
  await surface(host).input([{ type: 'mouseWheel', x, y, deltaX: -(input.deltaX ?? 0), deltaY: -(input.deltaY ?? 0) }])
  return surface(host).state()
}

async function screenshot(host: Host, input: { locator?: string }) {
  const rect = input.locator ? await inPage<{ x: number; y: number; width: number; height: number }>(host, 'rect', input.locator) : undefined
  const image = await surface(host).capture(rect)
  const { url, title } = await surface(host).state()
  return {
    textResultForLlm: `Screenshot of ${input.locator ?? 'the viewport'} on ${title ? `"${title}" ` : ''}${url}`,
    resultType: 'success',
    binaryResultsForLlm: [image],
  }
}

export const tools: PluginTool[] = [
  {
    name: 'browser_open', permission: 'network', readOnly: true,
    description: "Show the user this task's browser for review, optionally loading an http(s) URL. Returns the browser state.",
    parameters: schema({ url: { type: 'string', minLength: 1 } }),
    execute: ({ url }, host) => surface(host).open(url),
  },
  {
    name: 'browser_navigate', permission: 'network', readOnly: true,
    description: 'Load an http(s) URL, or go back, forward or reload. Resolves when loading finishes; failures are in state.error.',
    parameters: schema({ url: { type: 'string', minLength: 1 }, action: { type: 'string', enum: ['back', 'forward', 'reload'] } }),
    execute: (input, host) => navigate(host, input),
  },
  {
    name: 'browser_snapshot', permission: 'network', readOnly: true,
    description: 'List visible interactive, landmark and text elements in the viewport with locator, role, accessible name, value/state and rect [x, y, width, height]. Also returns URL, title, viewport, scroll position and the focused element.',
    parameters: schema({}),
    execute: (_input, host) => inPage(host, 'snapshot'),
  },
  {
    name: 'browser_click', permission: 'network', readOnly: true,
    description: 'Left-click the center of an element (scrolled into view first), or viewport coordinates x/y. Fails if the element is hidden or covered.',
    parameters: schema({ locator: locatorParam, x: coordinate, y: coordinate }),
    async execute(input, host) {
      await click(host, await target(host, input))
      return surface(host).state()
    },
  },
  {
    name: 'browser_type', permission: 'network', readOnly: true,
    description: 'Insert text into the focused element, or click locator first. clear replaces the existing content; submit presses Enter afterwards.',
    parameters: schema({ text: { type: 'string' }, locator: locatorParam, clear: { type: 'boolean' }, submit: { type: 'boolean' } }, ['text']),
    execute: (input, host) => type(host, input),
  },
  {
    name: 'browser_press', permission: 'network', readOnly: true,
    description: 'Press one key on the focused element, e.g. Enter, Tab, Escape, Backspace, ArrowDown, PageDown or a single character, with optional modifiers.',
    parameters: schema({ key: { type: 'string', minLength: 1 }, modifiers: { type: 'array', items: { type: 'string', enum: MODIFIERS }, uniqueItems: true } }, ['key']),
    async execute({ key, modifiers }, host) {
      await surface(host).input(keyEvents(key, modifiers))
      return surface(host).state()
    },
  },
  {
    name: 'browser_scroll', permission: 'network', readOnly: true,
    description: 'Scroll with the mouse wheel at an element (to scroll inside it) or the viewport center. Positive deltaY scrolls down, positive deltaX scrolls right, in CSS pixels.',
    parameters: schema({ deltaY: { type: 'number' }, deltaX: { type: 'number' }, locator: locatorParam }),
    execute: (input, host) => scroll(host, input),
  },
  {
    name: 'browser_screenshot', permission: 'network', readOnly: true,
    description: 'Capture a PNG of the viewport, or of one element scrolled into view.',
    parameters: schema({ locator: locatorParam }),
    execute: (input, host) => screenshot(host, input),
  },
]

function pageLabel(url: string) {
  try {
    const parsed = new URL(url)
    if (!parsed.host) return url
    return parsed.host + (parsed.pathname === '/' ? '' : parsed.pathname)
  } catch {
    return url
  }
}

function subject(selection: PickSelection) {
  if (selection.kind === 'area') {
    const { x, y, width, height } = selection.rect
    return `area ${Math.round(width)}x${Math.round(height)} at (${Math.round(x)}, ${Math.round(y)})`
  }
  const name = selection.name?.replace(/"/g, "'")
  return [selection.role || selection.tag, name && `"${name}"`, `(${selection.locator})`].filter(Boolean).join(' ')
}

function describePick(selection: PickSelection, page: { url: string; title: string }) {
  const where = pageLabel(page.url)
  return `${subject(selection)}${where ? ` on ${where}` : ''}`.replace(/\s+/g, ' ').trim()
}

export const surfaces: Record<'browser', WebSurfaceProvider> = {
  browser: { picker: pickerSource, describePick },
}

/** Maestro draws the whole browser surface from this one host WebView node; the package ships no UI code. */
export const runtime: BrowserRuntime = {
  rpc: {},
  ui: {
    render: () => ({ version: 1, root: 'browser', elements: { browser: { type: 'WebView', props: { resourceId: 'browser' } } } }),
  },
}
