# computer-use → host contract

The package owns tool schemas, instructions, app resolution, coordinate mapping, ownership checks,
error text and the native helper **source**. The host owns approval, execution scope, the helper
process (build/sign/spawn/kill) and screenshot files. Upstream: Pine `mcp/computer.ts` + helpers
at `097a20a7fb20d004dc1c6c761caf700fa3ecec3f`.

## H1 Helper sources and builds (package paths)

| Platform | Source | Build / run (Pine recipe, as implemented by host `extension-computer/helper.ts`) |
|---|---|---|
| macOS | `helpers/computer.swift` | `/usr/bin/swiftc -swift-version 5 -O -o <out> computer.swift` (needs Xcode CLT: check `xcode-select -p`). Ship prebuilt + signed for stable TCC identity. |
| Windows | `helpers/computer.cs` | .NET Framework 4 `csc.exe /nologo /optimize+ /platform:anycpu /target:winexe /reference:{UIAutomationClient,UIAutomationTypes,WindowsBase,System.Drawing,System.Windows.Forms,System.Web.Extensions}.dll /out:<out> computer.cs`; the host resolves Framework/GAC reference paths. |
| Linux X11 | `helpers/computer-linux.py` | `/usr/bin/python3 -I computer-linux.py`; needs `/usr/bin/xdotool`, `/usr/bin/import`, python `gi` Atspi 2.0 + `Xlib` (upstream Pine `linuxHelper()` checks). |

Argv: none in production. `--demo` opens a self-owned "Maestro Demo" window (tests only; a process may read its own AX tree without grants). Linux also has an internal `--notice` re-exec for the pill. Env: `MAESTRO_PROTECTED_PIDS`, `MAESTRO_PROTECTED_APP_IDS` (H3); Linux also `WINDOWID`/`DISPLAY`. stdio = pipes; spawn with `windowsHide`.

## H2 Wire protocol (JSON lines, identical on all three helpers)

- Request: one line `{"id": <number>, "cmd": "<command>", ...params}`.
- Answer: one line `{"id", "ok": true, ...fields}` or `{"id", "ok": false, "code", "error"}`. The host matches answers by `id`; malformed or unexpected replies fail and close the helper. The helper handles one request at a time on its main thread.
- Error `code`s the package maps to text: `accessibility`, `screen`, `gone`, `not_running`, `minimized`, `moved`, `elevated`, `undescribed`, `not_found`, `behind`, `failed`. Host process-exit failures use an Error message.
- Helper exits when stdin closes. Host timeout: 20 s per call (`open` 25 s, `type` 25 s). On timeout the host closes the helper without replaying the action; a fresh snapshot or screenshot is required before further actions.

Commands, and the access class the host should enforce as a backstop:

| cmd | params | returns | access | target |
|---|---|---|---|---|
| `status` | none (`ask` is rejected by the host) | `accessibility, screen, pid, host?: AppInfo, system?: "windows"\|"linux"` | read | none |
| `apps` | — | `apps: AppInfo[] (+windows), displays[], accessibility` | read | none |
| `find` | `app` (name/bundle/exe) | `running` + AppInfo | read | none (resolution) |
| `windows` | `pid` | `windows: Win[]` | read | pid |
| `frame` | `ref` (window) | `x,y,w,h` | read | ref |
| `whose` | `ref` | `pid, role, subrole, title` | read | ref |
| `at` | `x,y` | `pid?, name?, wpid?, wname?, role...` | read | none |
| `tree` | `pid, window?` | `window, windows, root, cut?` | read | pid |
| `menu` | `pid, ref?` | `items[]` | read | pid |
| `shot` | `edge, area, dir` + (`pid, ref`) or `display?` | `file, width, height, x, y, w, h, wx?, wy?, more?, display, displays` | read | pid, or **screen** |
| `open` | `app` | AppInfo + `launched` | action | app name |
| `activate` | `pid, ref?` | `front` | action | pid |
| `press` | `ref` | `done, x?, y?, selected?, unsure?` | action | ref → `whose` |
| `set` | `ref, text` | `done, x?, y?` | action | ref → `whose` |
| `click` | `x, y, pid, count?, button?` | — | action | pid |
| `drag` | `x, y, x2, y2, pid` | — | action | pid |
| `scroll` | `x, y, dx, dy, pid` | — | action | pid |
| `type` | `text, pid` | — | action | pid |
| `key` | `key, mods[], pid` | — | action | pid |
| `glow` | `pid?, x?, y?, ms, text?, noticeMs?` | — | overlay only | pid |

`AppInfo = { name, pid, bundle, host, front }`. **Canonical identity**: `bundle` is the macOS bundle id, or the program's full path on Windows/Linux; `pid` identifies the live instance. Approval key: `app:<bundle lowercased>` (fallback `app:<name lowercased>` when bundle is empty), label `name`; whole-display shot key `screen`.

`shot` writes the image into `dir` (host-owned scratch); the host validates, reads and deletes the file, returning its `base64` bytes to the package. Overlay is excluded from capture.

## H3 Self-protection

The helper reports `host: true` for the first GUI app in its parent-process chain (Windows also the launching console window; Linux also `WINDOWID`), **and** for every pid in `MAESTRO_PROTECTED_PIDS` and every bundle id (macOS) or program path (Windows/Linux) in `MAESTRO_PROTECTED_APP_IDS` (comma-separated env at spawn; all three helpers). The package also refuses `^com\.maestro\.desktop(\.|$)` and `(maestro.exe|maestro)$`. Read-only tools still work on Maestro, as upstream.

The macOS helper re-checks the point right before `click`/`drag`/`scroll` when `pid` is given (AX hit pid, else window owner) and fails with `moved` otherwise (upstream relied only on the earlier `at`).

## H4 Agreed flow (FINAL v2: `ExtensionHost.desktop.request({command,args})`)

1. Package sends `authorize {app, access: "read"|"action"}` or `authorize {screen: <display>, access: "read"}` before each tool that names an app or the whole screen (`apps` sends none). Host resolves `app` via helper `find` to canonical `bundle`/pid, checks/requests the lease grant (may suspend the run), and resolves `{ target, access }`; on refusal it rejects with an error the agent sees.
2. Package then sends raw helper commands from the H2 table, never `id`. The host's `extension-computer/helper.ts` assigns ids and applies timeouts (20 s; `open`/`type` 25 s). `ComputerRuntime` rechecks/requests live lease authority from `args.pid`/`args.ref` (via `apps`/`whose`) and the command's access class; `shot` without `pid` = `screen`.
3. `shot`: host injects its own `dir`, validates and reads the file, deletes it, and returns the answer with `base64` in place of `file`.
4. `status {ask}` is rejected by the host; the package never sends it (grant text tells the owner where to switch it on).
5. Failures reject with an Error message; helper failures use `ComputerHelperError.code`. Build patience uses `building` (helper not ready within ~20 s); process exit and timeout use ordinary Error messages. After `accessibility`/`screen`, the host closes the helper so the next inspection starts a fresh process and sees the new platform grant.
6. Package state per run (last picture, glow timing) lives in a bounded map keyed by task/extension/run; each call rebinds to the current `ExtensionHost`.

Tool metadata for the host: `apps`, `app_snapshot`, `app_screenshot` and `app_menu` are `permission: "read"`, `readOnly: true`; all others `permission: "write"`. `app_menu` authorizes as `read` for listing and sends `authorize {app, access: "action"}` just before picking an entry; the helper `press` it then sends is classified `action` by the host, so a read-only phase can list menus but not pick.

Owner settings: the provider exports `configuration` (`images`, `imageSize`, `block`; Pine defaults `true`, `1280`, `[]`) and reads `host.extension.configuration.get()` on every call. A blocked tool, or a picture tool with `images: false`, is refused at call time. Resolved: the provider exports the synchronous, pure `runtime.toolEnabled(name, configuration)` (Pine `toolsOffered` rule); the host filters offered tools and rechecks it per invocation.
