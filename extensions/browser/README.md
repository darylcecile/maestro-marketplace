# browser

Install from Maestro's Marketplace, then assign **browser** to an agent that has
the **network** permission and save the agent. Its next task activation receives
the browser tools and instructions. Each task has its own browser, shown in
Maestro's side panel. Existing in-flight turns continue.

The browser is for you to review the agent's work and give feedback. Agents use it
to show you what to review, to look at what you picked and to act when you ask, for
example to demonstrate something. They do not use it to test on their own.

## Tools

| Tool | Purpose |
| --- | --- |
| `browser_open` | Show the task's browser and optionally load a URL. |
| `browser_navigate` | Load a URL, or go `back`, `forward` or `reload`. |
| `browser_snapshot` | List visible controls, landmarks and text in the viewport with locators, roles, names, values and positions. |
| `browser_click` | Click an element by locator, or a viewport point. |
| `browser_type` | Type into the focused element or a locator; optionally clear first and press Enter after. |
| `browser_press` | Press one key with optional modifiers. |
| `browser_scroll` | Scroll the page, or inside an element. |
| `browser_screenshot` | Capture the viewport or one element as a PNG. |

Only `http:`, `https:` and `about:blank` pages can be opened. Agents act with
trusted mouse and keyboard input, the same as a person using the page.

A locator is a CSS selector, for example `#save`, `input[name="email"]` or
`main > div:nth-of-type(2) > button`. Snapshots and picks produce the same format,
and every tool that takes a `locator` accepts it.

## Pick

Select **Pick** in the browser toolbar, then click an element or drag to select an
area. Press Escape or select **Pick** again to cancel. The page does not receive
the clicks that you use to pick. Maestro attaches a screenshot of the selection to
the chat with a short label, for example
`button "Save" (#save) on localhost:5173/settings`. The agent can use the locator
in the label with the browser tools.

## Package and host contract

`plugin.json` follows Agent Plugins 1.0.0 and declares the client extension
`io.github.darylcecile.maestro` with API version 3, the bundled
`io.github.darylcecile.maestro/provider.js`, no extra capabilities, one named
surface `browser` (title **Browser**, host icon `globe`) and one web view resource
`browser`. The provider is a self-contained ES module with no imports. It exports:

- `instructions`: working guidance for the agent.
- `tools`: the tool definitions above, all requiring the `network` permission. They
  change only the page, never task files or extension data, so they are marked
  `readOnly` and stay available to read-only task runs.
- `surfaces.browser.picker`: the source of the in-page picker function.
- `surfaces.browser.describePick`: builds the label for a pick.
- `runtime.ui`: built by `defineSurfaces` from `@maestro/extensions` in
  [src/surface.tsx](src/surface.tsx), where the `browser` surface is the TSX
  component `<WebView resourceId="browser" />`. It renders Maestro's
  host-rendered spec, a single root `WebView` node with `resourceId: "browser"`.

Maestro draws the whole surface: the toolbar (back, forward, reload, address,
Pick, expand, open in window or dock, close) and the native page. It owns the
browser view, its persistent session, placement in the side panel, the expanded
view and its own window, input dispatch, screenshots and chat attachments, and
supplies the narrow surface described in [src/host-api.ts](src/host-api.ts). The
same page moves between placements without reloading, and `browser_open` shows the
surface. Closing the browser from its toolbar or the task's Browser button discards
the page. Page code runs in an isolated world: it reads the page DOM but not the
page's JavaScript, and it never marks the page DOM with its own attributes. The
package ships no UI code beyond that one host node.

Maestro accepts only its reviewed first-party repository path and pins the exact
SHA-256 digests of `provider.js` and the whole package. Every change requires
matching pin updates in Maestro. A Maestro host that keeps an earlier reviewed
version 1 release continues to run that installation with its original browser
panel until the owner uninstalls and reinstalls the package.

Build with Node and `npm install --ignore-scripts && npm run build` in this
directory (esbuild is pinned to 0.28.2). esbuild compiles TSX with the automatic
JSX runtime and bundles React and `@maestro/extensions` (from the vendored
`../../sdk/maestro-extensions-0.1.0.tgz`) into the provider. The committed
distribution requires no installation scripts or production dependencies.
