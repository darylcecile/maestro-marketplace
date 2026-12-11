import { defineSurfaces, type ExtensionRuntime } from '@maestro/extensions'
import { Explorer } from './explorer/Explorer.tsx'
import { LifecycleSurface } from './lifecycle/LifecycleSurface.tsx'
import { NotesSurface } from './notes/NotesSurface.tsx'

export const instructions = `Surface Explorer is documentation for extension authors. It has no tools.
If the user asks how to build a Maestro extension surface, suggest opening Surface Explorer: it shows each native component working next to the React TSX source that produced it.`

export const tools: unknown[] = []

// Each key is a surface id declared in plugin.json.
export const runtime = {
  rpc: {},
  ui: defineSurfaces({
    explorer: Explorer,
    lifecycle: LifecycleSurface,
    notes: NotesSurface,
  }),
} satisfies ExtensionRuntime
