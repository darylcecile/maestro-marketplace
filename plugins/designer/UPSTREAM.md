# Upstream provenance

- Source: https://github.com/pmndre/pine (branch `next`)
- Pinned commit: `097a20a7fb20d004dc1c6c761caf700fa3ecec3f`
- License: MIT, Copyright (c) 2026 Paul Henschel — full text in `LICENSE-PINE`.

| Package file | Upstream file | Changes |
|---|---|---|
| `src/core/design.ts` | `src/design.ts` | one type annotation (TS7022) |
| `src/frame/design-frame.ts`, `src/frame/design.html` | `desktop/src/design-frame.ts`, `desktop/design.html` | import path; built as a classic script for the opaque-origin frame |
| `src/frame/csp.ts` | `desktop/electron/daemon.ts` `DESIGN_CSP` | extracted; also declared in `plugin.json` |
| `src/domain/store.ts` | `src/design-store.ts`, `src/workspace-view.ts` (bundling/export), `src/design-export.ts` (naming/limits) | host `ExtensionFiles` instead of node:fs; preimage-guarded saves; host render; no pruning |
| `src/domain/tool.ts` | `src/tools.ts` `design` tool | JSON Schema; task files reported at host and worker paths |
| `src/domain/state.ts` | `src/agents.ts` `designOf`/`setDesign` | view state in host state; selection/pins in host context (`id` ↔ `pinId`) |
| `src/renderer/Design.tsx` | `desktop/src/Design.tsx` | transport facade; preimage saves with reload on conflict; host frame URL; image assets via RPC; exports via host save dialog |
| `src/renderer/design/*.tsx`, `types.ts` | `desktop/src/design/*` | import paths; inspector sizes in host storage |
| `src/renderer/components/**` | `desktop/src/components/**` | Base UI / react-resizable-panels replaced by UISDK, Pine classes kept |
| `src/renderer/lib/*` | `desktop/src/lib/pan-zoom.ts`, `utils.ts` | none |
| `src/renderer/index.css` | `desktop/src/index.css` | Design-relevant rules only; light-theme role values added |
| `src/renderer/pine/*` | `desktop/src/model.ts`, `api.ts`, `bridge.ts` (Design parts) | rewritten as the single Maestro transport adapter |

Every ported file starts with a header naming its upstream path, the commit and the MIT notice.

Source editing: Pine's Design pane has no source editor (its Files tab uses CodeMirror, which is not part of Design), so Designer ships none and does not include Monaco. Custom CSS stays Pine's property/value rows.
