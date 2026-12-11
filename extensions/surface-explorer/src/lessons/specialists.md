Designer and WebView are not general-purpose components. Each needs a matching manifest declaration and provider contract. Designer must be the root of its surface. WebView can be the root or composed inside other components. Surface Explorer does not render them. Use the complete packages below as references.

## Designer

`<Designer protocol={1} />` shows Maestro's design workspace. The host draws the canvas, inspector and controls. Your provider supplies the documents.

- Capabilities: `files`, `dialogs`, `render`, `context`.
- The provider implements Designer's fixed domain RPC methods for workspaces, frames, imports, assets and exports.
- Reference: [Designer package](https://github.com/darylcecile/maestro-marketplace/tree/802ad80121bc3dee08ad761a96d81f9212a8345a/plugins/designer), with its [surface](https://github.com/darylcecile/maestro-marketplace/blob/802ad80121bc3dee08ad761a96d81f9212a8345a/plugins/designer/src/surface.tsx) and [provider](https://github.com/darylcecile/maestro-marketplace/blob/802ad80121bc3dee08ad761a96d81f9212a8345a/plugins/designer/src/domain/provider.ts).

## WebView

`<WebView resourceId="browser" />` shows a native page with Maestro's browser toolbar.

- Declare `"webviews": [{ "id": "browser", "title": "Browser" }]` next to `surfaces`. `resourceId` names that declaration; it is not a URL.
- The provider exports `surfaces.browser` with a `picker` script and `describePick` formatter for the Pick tool.
- As the root of a surface, it uses Maestro's browser toolbar directly. Composed inside other components, it keeps the surface's frame.
- Tools drive the page with `host.surface('browser')` and need the agent's `network` permission.
- Reference: [Browser package](https://github.com/darylcecile/maestro-marketplace/tree/802ad80121bc3dee08ad761a96d81f9212a8345a/extensions/browser), with its [surface](https://github.com/darylcecile/maestro-marketplace/blob/802ad80121bc3dee08ad761a96d81f9212a8345a/extensions/browser/src/surface.tsx) and [provider](https://github.com/darylcecile/maestro-marketplace/blob/802ad80121bc3dee08ad761a96d81f9212a8345a/extensions/browser/src/index.ts).
