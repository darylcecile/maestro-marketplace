# Upstream provenance

- Pine: https://github.com/pmndre/pine, pinned `097a20a7fb20d004dc1c6c761caf700fa3ecec3f`, MIT (`LICENSE-PINE`).
- Playwright MCP 0.0.86 tool schemas, Apache-2.0 (`LICENSE-PLAYWRIGHT-MCP`).

| Package file | Upstream | Changes |
|---|---|---|
| `src/core/browser.ts` | `mcp/browser.ts` `readTabs`, `changedTab` | none |
| `src/core/policy.ts` | `mcp/browser.ts` tool lists, `isBrowserSteering`, `NO_CHROME`, to_chrome/to_pine texts | Maestro names; `browser_connect`/`browser_disconnect`; no window tools |
| `src/core/playwright-tools.json` | `@playwright/mcp` 0.0.86 `tools/list`, all capabilities | ALWAYS_BLOCKED removed; `capability` tag added |
| `src/provider/tools.ts` | `mcp/browser.ts` `toolAllowed`, relay (`guarded`, `place`) | per call against host operations; the owner's browser only; artifacts via `host.artifacts.save` |
| `chrome/extension/*` | `extension/` | host name, Maestro texts, `select` and `activity` requests, `selected`/`changed` events, own key and icons |
| `chrome/host/relay.mjs` | new (Pine's `mcp/chrome.ts` lives in Maestro's host as the socket end) | — |

Every ported file starts with a header naming its upstream path, the commit and the MIT notice.

browser-use works only in the owner's own Chrome, Brave or Edge (Pine's "your own browser"). It has no browser pane
of its own; Maestro's embedded browser is a separate extension. Setup and status are owner controls in Maestro's
extension settings. Pine's guard proxy does not apply: the owner's browser is theirs, as in Pine.
