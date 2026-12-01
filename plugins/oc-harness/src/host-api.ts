/** Version 1: a host supplies capabilities; the package never imports host modules. */
export interface FileChange {
  path: string
  content: string | null
  /** null means the path must not exist; a string is the exact read preimage. */
  expected: string | null
}
export interface TaskRef { taskIds?: string[]; taskNumbers?: number[] }
export interface Host {
  signal: AbortSignal
  read(path: string): Promise<{ text: string } | { entries: { name: string; kind: 'file' | 'directory' | 'other' }[] }>
  matchGlob(path: string, pattern: string): boolean
  grepFile(path: string, pattern: string, literal: boolean, caseSensitive: boolean, limit: number): Promise<{ line: number; text: string }[]>
  apply(changes: FileChange[], ref: TaskRef): Promise<unknown>
  shell(input: { command: string; cwd?: string; timeoutMs?: number } & TaskRef): Promise<unknown>
  fetch(url: string, timeoutSeconds: number): Promise<{ status: number; ok: boolean; contentType: string; body: string; truncated: boolean }>
  skill(id: string): Promise<{ name: string; markdown: string; directory: string; files: string[] }>
}
export interface PluginTool {
  name: string
  description: string
  permission: 'read' | 'write' | 'shell' | 'network' | 'skill'
  parameters: Record<string, unknown>
  execute(input: any, host: Host): Promise<unknown>
}
