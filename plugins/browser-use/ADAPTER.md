# browser-use ↔ Maestro host (external browser only)

Contract: Maestro extension API v2 (`src/shared/extensions.ts`). The package calls
`host.extension.browser.request(operation, params)` from tools (actor agent). No renderer, no pane, no
TaskSurfaces fallback: every operation is on the task's hold on the owner's own browser.

## Operations

| Operation | Params | Result |
|---|---|---|
| `connect` | `{ browser?: 'chrome' \| 'brave' \| 'edge', connectionId?: string }` | `BrowserState`; attaches the task's tab group on that connection (enter); error when it is not connected |
| `disconnect` | `{}` | `BrowserState`; leaves the group: tabs the task opened close (`clear`), the owner's stay (`leave`) |
| `state` | `{}` | `BrowserState` (`external: null` when not attached) |
| `tools` | `{}` | official schemas filtered by ALWAYS_BLOCKED and the owner policy |
| `tool` | `{ name, args }` | MCP `CallToolResult` (`content`, `isError`, `artifacts?`). Attaches on demand to the connected (selected) browser; when none is connected it fails with a message to connect the extension in the browser-use settings. No embedded default. |
| `activity` | `{ active }` | `{}` → extension `activity {tabId, active}` (Pine's pointer glow) |

`BrowserState`: `{ external: string | null, connections: [{id, browser, name}], tabs: [{id, title, url}], activeTabId, url, error? }`.
`browser_connect` picks the connection: the agent's `connectionId`/`browser`, else the owner's `browser` setting, else
the only connection; with several fitting ones it fails and lists them (name, browser, connectionId).

Owner-only, taskless (`extensions.browserSetup` in the extension settings UI): registration and status. Not an agent
operation. The agent never registers, launches or
restarts a browser.

## Agent tools: the official Playwright MCP on the owner's tab group

The host runs `@playwright/mcp` 0.0.86 with `--cdp-endpoint` on the scoped CDP endpoint of the task's tab group:

- `--caps`: `storage,vision` always (Pine), plus the owner's `caps` setting.
- `--image-responses omit` when the owner's `images` is false, else `allow`.
- `--output-dir <task scratch>`, `--file-paths absolute`, `--block-service-workers`, `--no-webmcp`, `--ignore-roots`.
- Text results: links to files in the scratch dir are inlined (Pine `inlineFiles`). Files come back as validated
  `artifacts [{name, mimeType, data, sourcePath?}]`; the package saves each with `host.artifacts.save` and names
  `path` and `workerPath`, putting `path` where the text named `sourcePath`. A file that cannot be saved fails a
  file-only tool; screenshot images still reach the agent. Scratch goes with the worker run.
- Calls run one at a time per task.

Public names: every tool is registered as `browser_use_<name>` (Maestro's embedded browser extension has its own
`browser_*` tools, and two providers may not share a name). The backend always gets the official name
(`tool {name: 'browser_snapshot'}`). Mapping, the only one: `browser_use_<x>` ↔ `browser_<x>`. Owner settings
`block` and `toolList` may hold either form; the backend's policy parser must normalize them the same way
(strip `browser_use_` → `browser_`). Tool results are passed through unaltered (only the agreed `sourcePath`
scratch links are replaced by the saved path).

The package registers the 67 Playwright tools (`src/core/playwright-tools.json`) plus `browser_use_connect` and
`browser_use_disconnect` (official `browser_connect`/`browser_disconnect`); `runtime.toolEnabled(name, settings)` hides what the settings exclude (Pine `toolAllowed`:
core / all / list, block, the storage gate, capabilities). Settings: `tools`, `toolList`, `block`, `caps` (storage tools need `storage`), `images`, `browser` (`auto` | `chrome` | `brave` | `edge`).
No proxy settings: the owner's browser is not behind Maestro's guard (as in Pine).

## Owner's browser connector

Pine extension protocol 1 (`hello`, `enter/open/close/leave/clear/cdp` from Maestro; `cdp/joined/gone` from the
extension; messages over 1 MB in base64 `part`s), plus `select {tabId}`, `activity {tabId, active}` and the events
`selected {tabId}` and `changed {tabId, title?, url?}`. `hello.browser` names Brave by `navigator.brave` (its brands say Chromium).

`NativeBrowserAssets`: `host: 'io.github.darylcecile.maestro.browser'`, `extensionId: 'inkffggkafpajgaapcijgopkhhlaaibm'`
(from the public key in `chrome/extension/manifest.json`), `helper: 'chrome/host/relay.mjs'`, `helperSha256` =
`shasum -a 256 chrome/host/relay.mjs`, `extension: 'chrome/extension'`.

Registration (host, on the owner's Connect only): a launcher
`ELECTRON_RUN_AS_NODE=1 exec "<process.execPath>" "<package>/chrome/host/relay.mjs" --socket "<socket>" "$@"` and the
native manifest `{name, description, path: <launcher>, type: 'stdio', allowed_origins: ['chrome-extension://<id>/']}`
in each chosen browser's `NativeMessagingHosts` folder (registry on Windows). The relay refuses a caller origin outside
`EXTENSION_IDS`, connects to the owner-only socket / pipe, and pipes the frames (UInt32LE length + JSON) both ways.
The extension retries `connectNative` every 30 s (an alarm), so it connects without a browser restart.
