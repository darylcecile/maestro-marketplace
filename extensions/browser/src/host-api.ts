/** Version 3: Maestro supplies the task's browser surface and draws its UI; the package never imports host modules. */
export interface Rect { x: number; y: number; width: number; height: number }

export interface WebState {
  open: boolean
  placement: 'side' | 'expanded' | 'window' | null
  url: string
  title: string
  loading: boolean
  canGoBack: boolean
  canGoForward: boolean
  viewport: { width: number; height: number }
  error?: { code: number | string; description: string; url: string }
}

export type Modifier = 'shift' | 'control' | 'alt' | 'meta'
export type InputEvent =
  | { type: 'mouseMove' | 'mouseDown' | 'mouseUp'; x: number; y: number; button?: 'left' | 'right' | 'middle'; clickCount?: number }
  | { type: 'mouseWheel'; x: number; y: number; deltaX: number; deltaY: number }
  /** keyCode follows Electron sendInputEvent (accelerator key names or single characters). */
  | { type: 'keyDown' | 'keyUp' | 'char'; keyCode: string; modifiers?: Modifier[] }

export interface ImageResult { type: 'image'; mimeType: 'image/png'; data: string; description: string }

/** Bound to the running task. Every call except open/state throws while the browser is closed. */
export interface WebSurface {
  state(): Promise<WebState>
  open(url?: string): Promise<WebState>
  navigate(url: string): Promise<WebState>
  back(): Promise<WebState>
  forward(): Promise<WebState>
  reload(): Promise<WebState>
  /** source is a function expression `(arg) => …` run in an isolated world. */
  evaluate(source: string, arg?: unknown): Promise<unknown>
  input(events: InputEvent[]): Promise<void>
  insertText(text: string): Promise<void>
  capture(rect?: Rect): Promise<ImageResult>
}

export interface Host {
  surface(id: 'browser'): WebSurface
}

export interface PluginTool {
  name: string
  description: string
  permission: 'network'
  /** The tool changes only the page, never task files or extension data. */
  readOnly: true
  parameters: Record<string, unknown>
  execute(input: any, host: Host): Promise<unknown>
}

export type PickSelection =
  | { kind: 'element'; rect: Rect; locator: string; tag: string; role?: string; name?: string; text?: string; attributes?: Record<string, string> }
  | { kind: 'area'; rect: Rect }

export interface WebSurfaceProvider {
  /** Source of `() => Promise<PickSelection | null>`; must define globalThis.__maestroPickCancel. */
  picker: string
  describePick(selection: PickSelection, page: { url: string; title: string }): string
}

/** Maestro's host-rendered spec: one root WebView showing the declared `browser` web view. */
export interface BrowserUISpec { version: 1; root: 'browser'; elements: { browser: { type: 'WebView'; props: { resourceId: 'browser' } } } }
export interface BrowserRuntime {
  rpc: Record<string, never>
  ui: { render(surfaceId: string): BrowserUISpec }
}
