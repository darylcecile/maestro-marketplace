/**
 * Maestro v2 extension contract (src/shared/extensions.ts) and the external browser operations agreed with the
 * backend (ADAPTER.md), restated: the package never imports host modules.
 */
export interface ImageResult { type: 'image'; mimeType: 'image/png'; data: string; description: string }

/** The task's hold on the owner's browser. */
export interface BrowserState {
  /** The owner's browser this task works in (e.g. "Chrome"), or null when it is not connected. */
  external: string | null
  /** The owner's browsers whose Maestro extension answers now (several profiles of one brand each have their own id). */
  connections?: { id: string; browser: 'chrome' | 'brave' | 'edge'; name: string }[]
  tabs: { id: string; title: string; url: string }[]
  activeTabId: string | null
  url: string
  error?: { code: number | string; description: string; url: string }
}

export interface ExtensionBrowserHost { request<T = unknown>(operation: string, params?: unknown): Promise<T> }

export interface ExtensionHost {
  readonly apiVersion: 2
  readonly task: { id: string; agentId?: string; runId?: string }
  readonly extensionId: string
  readonly signal: AbortSignal
  state: { get<T>(key: string): Promise<T | undefined>; set(key: string, value: unknown): Promise<void> }
  browser: ExtensionBrowserHost
  /** Saves a generated file under a fresh host-chosen path in the task's extension files (no destination, no overwrite). */
  artifacts: { save(file: { name: string; bytes: Uint8Array }): Promise<{ name: string; path: string; workerPath: string }> }
  /** Owner settings of the installation (validated against the provider's `configuration` schema). */
  configuration?: { get<T>(): Promise<T> }
}

/** The v1 tool host, which v2 extends with `extension`. */
export interface ToolHost { signal: AbortSignal; extension: ExtensionHost }

export interface ToolResult {
  textResultForLlm: string
  resultType: 'success' | 'failure'
  binaryResultsForLlm?: ImageResult[]
}

export interface PluginTool {
  name: string
  description: string
  permission: 'network'
  readOnly?: boolean
  parameters: Record<string, unknown>
  execute(input: any, host: ToolHost): Promise<ToolResult>
}

export interface ExtensionRuntime {
  rpc: Record<string, (params: any, host: ExtensionHost) => unknown | Promise<unknown>>
  /** Pure and synchronous: whether a tool is offered under the owner's settings. */
  toolEnabled?(name: string, configuration: Record<string, unknown>): boolean
}
