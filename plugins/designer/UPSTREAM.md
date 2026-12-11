# Upstream provenance

- Source: https://github.com/pmndre/pine (branch `next`)
- Pinned commit: `097a20a7fb20d004dc1c6c761caf700fa3ecec3f`
- License: MIT, Copyright (c) 2026 Paul Henschel — full text in `LICENSE-PINE`.

| Package file | Upstream file | Changes |
|---|---|---|
| `src/core/design.ts` | `src/design.ts` | one type annotation (TS7022) |
| `src/domain/store.ts` | `src/design-store.ts`, `src/workspace-view.ts` (bundling/export), `src/design-export.ts` (naming/limits) | host `ExtensionFiles` instead of node:fs; preimage-guarded saves; host render; no pruning |
| `src/domain/tool.ts` | `src/tools.ts` `design` tool | JSON Schema; task files reported at host and worker paths |
| `src/domain/state.ts` | `src/agents.ts` `designOf`/`setDesign` | view state in host state; selection/pins in host context (`id` ↔ `pinId`) |

Every ported file starts with a header naming its upstream path, the commit and the MIT notice.

The Design pane UI (`desktop/src/Design.tsx`, `desktop/src/design/*`, its components, `desktop/src/lib/*`,
`desktop/src/index.css`), the sandboxed artboard frame (`desktop/src/design-frame.ts`, `desktop/design.html`) and its
policy (`desktop/electron/daemon.ts` `DESIGN_CSP`) moved into Maestro's host Designer specialist
(`src/renderer/extensions/designer/` and `src/shared/extension-designer.ts` in the Maestro repository). Maestro keeps
its own copy of `src/core/design.ts` for the canvas and artboard frame.

Source editing: Pine's Design pane has no source editor (its Files tab uses CodeMirror, which is not part of Design), so
Designer ships none and does not include Monaco. Custom CSS stays Pine's property/value rows.
