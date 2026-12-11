/** Type-only subset of Maestro src/shared/extensions.ts and extension-ui.ts (extension contract v3) used by this provider. Keep in sync. */
export const EXTENSION_API_VERSION = 3 as const
export type ExtensionCapability = 'files' | 'dialogs' | 'render' | 'context' | 'browser' | 'desktop'
export interface ExtensionRef { taskId: string; extensionId: string }
export interface ExtensionManifest {
  apiVersion: 3
  provider: './io.github.darylcecile.maestro/provider.js'
  capabilities: ExtensionCapability[]
  /** Named host-rendered contributions; `icon` names an artwork in Maestro's fixed host icon set. */
  surfaces?: { id: string; title: string; icon?: string }[]
}
/** This provider renders only the root host Designer specialist; Maestro's extension-ui.ts defines every element. */
export type ExtensionUIElement = { type: 'Designer'; props: { protocol: 1 } }
export interface ExtensionUISpec { version: 1; root: string; elements: Record<string, ExtensionUIElement> }
export interface ExtensionRect { x: number; y: number; width: number; height: number }
export interface ExtensionSelection {
  source: 'canvas' | 'browser' | 'desktop'
  file: string
  selector?: string; tag?: string; id?: string; classes?: string[]
  nodeId?: string
  text?: string; html?: string; attrs?: Record<string, string>; styles?: Record<string, string>
  rect?: ExtensionRect; lines?: { start: number; end: number }
  /** Optional capture; the host converts inline image bytes into a task attachment. */
  image?: { mimeType: 'image/png'; data: string }
  attachment?: { name: string; label: string }
}
export interface ExtensionPin extends ExtensionSelection { pinId: string; note: string; x?: number; y?: number; at?: number }
export interface ExtensionContext {
  selection: ExtensionSelection | null
  pins: ExtensionPin[]
  /** Existing task thread to receive these pins; undefined is the main draft. */
  parentId?: string
}
export interface ExtensionFileStat { kind: 'file' | 'directory'; size: number; mtimeMs: number }
export interface ExtensionFiles {
  /** Durable task-owned folder. Workers see the same files at workerRoot. */
  readonly root: string
  readonly workerRoot: string
  read(path: string): Promise<Uint8Array>
  /** expected: previous bytes, or null for create-only; mismatch leaves disk unchanged. */
  write(path: string, bytes: Uint8Array, options?: { expected?: Uint8Array | null }): Promise<void>
  list(path?: string): Promise<(ExtensionFileStat & { name: string })[]>
  stat(path: string): Promise<ExtensionFileStat | null>
  mkdir(path: string): Promise<void>
  rename(from: string, to: string): Promise<void>
  remove(path: string, options?: { recursive?: boolean }): Promise<void>
}
export interface ExtensionRenderRequest { html: string; format: 'png' | 'pdf'; width: number; height: number; scale?: number }
export interface ExtensionImportFile { path: string; bytes: Uint8Array }
export interface ExtensionArtifact { name: string; path: string; workerPath: string }
export interface ExtensionDesktopRequest { command: string; args: Record<string, unknown> }
/** Host-native resource adapters validate their own operation schemas. */
export interface ExtensionBrowserHost { request<T = unknown>(operation: string, params?: unknown): Promise<T> }
export interface ExtensionDesktopHost { request<T = unknown>(request: ExtensionDesktopRequest): Promise<T> }
export interface ExtensionHost {
  readonly apiVersion: 3
  readonly task: { id: string; agentId?: string; runId?: string }
  readonly extensionId: string
  readonly signal: AbortSignal
  /** Live effective source/context write grant; true for owner actions. Methods still enforce their capabilities. */
  readonly canWrite: boolean
  readonly files: ExtensionFiles
  /** Generated outputs get a fresh host-chosen path in the same readable task-file mount. */
  artifacts: { save(input: { name: string; bytes: Uint8Array }): Promise<ExtensionArtifact> }
  configuration: { get<T = Record<string, unknown>>(): Promise<T> }
  /** Provider-private bookkeeping; read-only tools may update it without file/context write authority. */
  state: { get<T>(key: string): Promise<T | undefined>; set(key: string, value: unknown): Promise<void> }
  emit(name: string, payload: unknown): void
  /** UI events, including tool-driven open, work without a mounted renderer. Omitting surfaceId targets the first surface. */
  view: { open(surfaceId?: string): Promise<void>; close(surfaceId?: string): Promise<void> }
  ui: { invalidate(surfaceId?: string): void }
  context: {
    get(): Promise<ExtensionContext>
    set(context: ExtensionContext): Promise<void>
    clearPins(ids: string[]): Promise<void>
  }
  dialogs: {
    chooseFolder(title?: string): Promise<string | null>
    chooseFiles(options?: { title?: string; extensions?: string[] }): Promise<string[]>
    saveFile(options: { name: string; bytes: Uint8Array }): Promise<boolean>
  }
  /** Tokens are issued only by an owner dialog. Imported data is bounded and symlinks are refused. */
  importFiles(token: string, limits?: { maxFiles?: number; maxBytes?: number }): Promise<ExtensionImportFile[]>
  render(request: ExtensionRenderRequest): Promise<Uint8Array>
  browser: ExtensionBrowserHost
  desktop: ExtensionDesktopHost
}
export interface ExtensionRuntime {
  rpc: Record<string, (params: any, host: ExtensionHost) => unknown | Promise<unknown>>
  ui?: {
    render(surfaceId: string, host: ExtensionHost): ExtensionUISpec | Promise<ExtensionUISpec>
  }
  toolEnabled?(name: string, configuration: Record<string, unknown>): boolean
  /** Owns the domain context, including selection. A null result suppresses it; the host only supplies a selection fallback when this hook is absent. */
  contextNote?(host: ExtensionHost): string | null | Promise<string | null>
  /** Domain-owned pin formatting; host clears only acknowledged IDs after send acceptance. */
  formatPins?(pins: ExtensionPin[], host: ExtensionHost): string | Promise<string>
}
