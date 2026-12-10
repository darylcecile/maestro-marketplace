// The agent's browser tools: Playwright MCP's own (run by Maestro's host through a scoped CDP endpoint on the tabs of
// the owner's own browser that this task holds) behind Pine's guard, and browser_connect / browser_disconnect.
// Ported from pmndre/pine @ 097a20a7fb20d004dc1c6c761caf700fa3ecec3f: mcp/browser.ts (toolAllowed, relay: guarded,
// next, fromBrowser notices, place). Copyright (c) 2026 Paul Henschel. MIT License; full notice in ../../LICENSE-PINE.
// Maestro changes: the relay's checks run per call in the provider against host operations instead of on a stdio
// stream; the browser is only ever the owner's own; files tools make are saved with host.artifacts.save.
import PLAYWRIGHT from '../core/playwright-tools.json'
import { changedTab, readTabs, type Tabs } from '../core/browser.ts'
import {
  ALWAYS_BLOCKED, CONNECT_DESCRIPTION, CONNECT_TOOLS, CORE_TOOLS, changedNotice, connected, DISCONNECT_DESCRIPTION, isBrowserSteering, looksOnly,
  NO_CHROME, notWhereLeft, officialName, publicName, refusedUrl,
} from '../core/policy.ts'
import type { BrowserState, ExtensionHost, ImageResult, PluginTool, ToolHost, ToolResult } from './host-api.ts'

interface UpstreamTool { name: string; capability: string; description: string; inputSchema: Record<string, unknown>; readOnly: boolean }
const UPSTREAM = PLAYWRIGHT as UpstreamTool[]
const CAPABILITY = new Map(UPSTREAM.map(t => [t.name, t.capability]))
const STORAGE_TOOLS = /^browser_(cookie|localstorage|sessionstorage)_/
const OWN = CONNECT_TOOLS
/** Tools whose answer is a picture: with pictures off, the agent is told why there is none. */
const IMAGE_TOOLS = ['browser_take_screenshot']

/** Pine's browser server options that mean something for the owner's own browser (no proxy there: it is theirs). */
export interface BrowserSettings {
  tools: 'core' | 'all' | 'list'
  toolList: string[]
  block: string[]
  caps: string[]
  images: boolean
  /** Which of the owner's browsers the agent works in: auto is the only one connected. */
  browser: 'auto' | Brand
}
const toolNames = { type: 'array', items: { type: 'string', pattern: '^browser_(use_)?[a-z_]+$' }, uniqueItems: true }
export const configuration = {
  title: 'Browser Use',
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      tools: { type: 'string', enum: ['core', 'all', 'list'], title: 'Agent tools', description: 'core: enough to read and operate a page. all: every tool of the capabilities below. list: only the tools named in Tool list.' },
      toolList: { ...toolNames, title: 'Tool list', description: 'With Agent tools set to list: the tools the agent gets.' },
      block: { ...toolNames, title: 'Blocked tools', description: 'Tools the agent never gets, e.g. browser_use_evaluate.' },
      caps: { type: 'array', items: { type: 'string', enum: ['storage', 'network', 'devtools', 'pdf', 'testing', 'config'] }, uniqueItems: true, title: 'Extra capabilities', description: 'storage: cookies and site storage. network: routes and offline mode. devtools: tracing, video, highlights. pdf: save as PDF. testing: assertions and locators. config: read the browser configuration.' },
      browser: { type: 'string', enum: ['auto', 'chrome', 'brave', 'edge'], title: 'Preferred browser', description: 'The browser the agent works in. Auto: the only connected one (with more than one, the agent asks).' },
      images: { type: 'boolean', title: 'Screenshots with pictures', description: 'Off for a model that cannot see: a screenshot comes back without its picture.' },
    },
  },
  defaults: { tools: 'core', toolList: [], block: [], caps: [], images: true, browser: 'auto' } satisfies BrowserSettings,
}

/** The owner's settings, tool names as the official browser_<name> (owners may write browser_use_<name>). */
export function settingsOf(values: Record<string, unknown> | undefined): BrowserSettings {
  const o: BrowserSettings = { ...configuration.defaults, ...(values as Partial<BrowserSettings>) }
  return { ...o, block: (o.block ?? []).map(officialName), toolList: (o.toolList ?? []).map(officialName) }
}

/** Pine's toolAllowed, on the owner's settings. Vision is always on (Pine passes it with storage to Playwright). */
export function toolAllowed(given: string, o: BrowserSettings): boolean {
  const name = officialName(given)
  if (ALWAYS_BLOCKED.includes(name) || o.block.includes(name)) return false
  if (OWN.includes(name)) return true
  const cap = CAPABILITY.get(name)
  if (!cap) return false
  if (STORAGE_TOOLS.test(name) && !o.caps.includes('storage')) return false
  if (cap !== 'core' && cap !== 'vision' && !o.caps.includes(cap)) return false
  return o.tools === 'all' ? true : (o.tools === 'core' ? CORE_TOOLS : o.toolList).includes(name)
}

// ---- one call ----------------------------------------------------------------------------------

interface McpContent { type: string; text?: string; data?: string; mimeType?: string }
/** A file a tool made, as the browser host validated it. */
interface Artifact { name: string; mimeType: string; data: string; /** Where the tool wrote it in its scratch folder, as its text names it. */ sourcePath?: string }
interface McpResult { content?: McpContent[]; isError?: boolean; artifacts?: Artifact[] }

const request = <T,>(host: ExtensionHost, operation: string, params: unknown = {}) => host.browser.request<T>(operation, params)
const call = (host: ExtensionHost, name: string, args: unknown) => request<McpResult>(host, 'tool', { name, args })
const textOf = (r: McpResult) => (r.content ?? []).filter(p => p.type === 'text').map(p => String(p.text)).join('\n')
const tabsNow = async (host: ExtensionHost): Promise<Tabs | undefined> => {
  const r = await call(host, 'browser_tabs', { action: 'list' }).catch(() => undefined)
  return r && !r.isError ? readTabs(textOf(r)) : undefined
}
const say = (text: string, isError = false): McpResult => ({ content: [{ type: 'text', text }], ...(isError ? { isError } : {}) })

/**
 * Pine's `guarded`: the owner uses the same browser. Before a call, compare the tabs with what the agent last saw; if
 * they changed, follow the changed tab. A look is answered with a notice; a call that would act is not carried out.
 */
async function guarded(host: ExtensionHost, name: string, args: any): Promise<McpResult> {
  const seen = await host.state.get<Tabs>('seen')
  const now = seen ? await tabsNow(host) : undefined
  const front = now && seen ? changedTab(seen, now) : undefined
  const dispatch = async () => {
    if (isBrowserSteering(name, args) && name !== 'browser_navigate') await request(host, 'activity', { active: true }).catch(() => undefined)
    return call(host, name, args)
  }
  if (!now || front === undefined) return dispatch()
  if (front !== now.current) await call(host, 'browser_tabs', { action: 'select', index: front })
  const tab = now.tabs[front]
  const where = `${tab.title || 'a page'} (${tab.url})`
  if (looksOnly(name, args)) {
    const result = await dispatch()
    return { ...result, content: [{ type: 'text', text: changedNotice(where) }, ...(result.content ?? [])] }
  }
  const snap = await call(host, 'browser_snapshot', {})
  await host.state.set('seen', await tabsNow(host))
  return say(notWhereLeft(where, textOf(snap)))
}

type Brand = 'chrome' | 'brave' | 'edge'

/**
 * Pine's `place`, into the owner's browser: attaches this task to its tab group. The browser is the one the agent was
 * told (`browser`, `connectionId`), else the owner's setting, else the only one that is connected.
 */
async function connect(host: ExtensionHost, settings: BrowserSettings, args: { browser?: Brand; connectionId?: string }): Promise<McpResult> {
  const { connections = [] } = await request<BrowserState>(host, 'state')
  const brand = args.browser ?? (settings.browser === 'auto' ? undefined : settings.browser)
  const fits = connections.filter(c => (!args.connectionId || c.id === args.connectionId) && (!brand || c.browser === brand))
  if (!fits.length) return say(connections.length ? `${brand ? `Your owner's ${brand} is not connected` : 'That browser is not connected'}. Connected: ${connections.map(c => `${c.name} (${c.browser}, connectionId ${c.id})`).join(', ')}.` : NO_CHROME, true)
  if (fits.length > 1) return say(`More than one of your owner's browsers is connected: ${fits.map(c => `${c.name} (${c.browser}, connectionId ${c.id})`).join(', ')}. Ask your owner which one, then call browser_use_connect with its connectionId.`, true)
  const s = await request<BrowserState>(host, 'connect', { browser: fits[0].browser, connectionId: fits[0].id })
  const tabs = await tabsNow(host)
  await host.state.set('seen', tabs)
  const page = s.url && s.url !== 'about:blank' ? s.url : undefined
  return say(connected(s.external, page, (tabs?.tabs ?? []).filter(t => t.url && t.url !== 'about:blank' && t.url !== page)))
}

/** Pine's `place`, back out: this task lets go of the owner's browser; the tabs it opened close, theirs stay. */
async function disconnect(host: ExtensionHost): Promise<McpResult> {
  const s = await request<BrowserState>(host, 'state')
  if (!s.external) return say('This task holds no browser of your owner\'s.')
  await request<BrowserState>(host, 'disconnect')
  await host.state.set('seen', undefined)
  return say(`This task let go of your owner's browser (${s.external}). The tabs you opened there are closed; theirs stay open, and you no longer see them.`)
}

/**
 * The files a tool made (traces, videos, PDFs, pictures), saved as generated files in the task's extension files,
 * where the worker reads them again. The tool's scratch folder goes when its run ends, so it is never named. A file
 * that could not be saved is said as not kept, with why.
 */
async function keep(host: ExtensionHost, result: McpResult): Promise<{ lines: string[]; lost: number }> {
  const lines: string[] = []
  let lost = 0
  for (const a of result.artifacts ?? []) {
    const name = a.name.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^\.+/, '').slice(0, 120) || 'artifact'
    try {
      const saved = await host.artifacts.save({ name, bytes: Uint8Array.from(atob(a.data), c => c.charCodeAt(0)) })
      lines.push(`File ${saved.name}: ${saved.path} (shell: ${saved.workerPath})`)
      // The scratch folder goes with the run: the tool's own words point at the kept file instead.
      if (a.sourcePath) for (const part of result.content ?? []) if (part.type === 'text' && part.text) part.text = part.text.split(a.sourcePath).join(saved.path)
    } catch (error) {
      lost++
      if (a.sourcePath) for (const part of result.content ?? []) if (part.type === 'text' && part.text) part.text = part.text.split(a.sourcePath).join(`${name} (not kept)`)
      lines.push(`File ${name} (${a.mimeType}) was made but not kept: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return { lines, lost }
}

async function execute(name: string, args: any, tool: ToolHost): Promise<ToolResult> {
  const host = tool.extension
  const settings = settingsOf(await host.configuration?.get<Record<string, unknown>>())
  if (!toolAllowed(name, settings)) return { textResultForLlm: `The tool ${publicName(name)} is not available.`, resultType: 'failure' }
  const url = name === 'browser_navigate' || (name === 'browser_tabs' && args?.action === 'new') ? refusedUrl(args?.url) : undefined
  if (url) return { textResultForLlm: url, resultType: 'failure' }
  let result: McpResult
  try {
    result = name === 'browser_connect' ? await connect(host, settings, args ?? {})
      : name === 'browser_disconnect' ? await disconnect(host)
      : await guarded(host, name, args ?? {})
  } catch (error) {
    result = say(error instanceof Error ? error.message : String(error), true)
  }
  if (!OWN.includes(name)) {
    const after = await request<BrowserState>(host, 'state').catch(() => undefined)
    if (name === 'browser_close' && !result.isError) await host.state.set('seen', undefined)
    else if (after?.external) await host.state.set('seen', await tabsNow(host))
  }
  const saved = await keep(host, result)
  const images: ImageResult[] = settings.images ? (result.content ?? []).filter(p => p.type === 'image' && p.data).map(p => ({ type: 'image', mimeType: (p.mimeType ?? 'image/png') as 'image/png', data: p.data!, description: name })) : []
  const text = [textOf(result), saved.lines.join('\n'), !settings.images && (IMAGE_TOOLS.includes(name) || (result.content ?? []).some(p => p.type === 'image') || (result.artifacts ?? []).some(a => a.mimeType.startsWith('image/'))) ? '(Pictures are left out: this browser is set up for a model that cannot see.)' : ''].filter(Boolean).join('\n')
  // A tool whose output is a file failed when that file could not be kept; a picture that reached the agent still counts.
  const failed = result.isError || (saved.lost > 0 && !images.length)
  return { textResultForLlm: text || (failed ? 'The browser did not do it.' : 'Done.'), resultType: failed ? 'failure' : 'success', ...(images.length ? { binaryResultsForLlm: images } : {}) }
}

const NAMES = new Set([...UPSTREAM.map(t => t.name), ...OWN])
/** Our tool names in a static description, as the agent sees them (browser_use_). Never applied to tool results. */
const describe = (text: string) => text.replace(/\bbrowser_[a-z_]+\b/g, n => (NAMES.has(n) ? publicName(n) : n))

const OWN_DESCRIPTIONS: Record<string, string> = { browser_connect: CONNECT_DESCRIPTION, browser_disconnect: DISCONNECT_DESCRIPTION }

/** Playwright's schemas as they are, without the JSON Schema dialect marker. */
const parameters = ({ $schema: _, ...schema }: Record<string, unknown>) => schema

export const tools: PluginTool[] = [
  ...UPSTREAM.map((t): PluginTool => ({
    name: publicName(t.name),
    description: describe(t.description),
    permission: 'network',
    ...(t.readOnly ? { readOnly: true } : {}),
    parameters: parameters(t.inputSchema),
    execute: (args, host) => execute(t.name, args, host),
  })),
  ...OWN.map((name): PluginTool => ({
    name: publicName(name),
    description: describe(OWN_DESCRIPTIONS[name]),
    permission: 'network',
    parameters: name === 'browser_connect'
      ? { type: 'object', properties: {
          browser: { type: 'string', enum: ['chrome', 'brave', 'edge'], description: 'Which of your owner\'s browsers, when they named one. Without it, the one set in Maestro, or the only one connected.' },
          connectionId: { type: 'string', description: 'One connected browser profile, from the list given when more than one is connected.' },
        }, additionalProperties: false }
      : { type: 'object', properties: {}, additionalProperties: false },
    execute: (args, host) => execute(name, args, host),
  })),
]
