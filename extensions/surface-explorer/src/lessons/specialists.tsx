// Recipes for the two specialist components. Surface Explorer does not register these surfaces:
// each needs the manifest declaration and provider contract described in the Demo tab.
import { Designer, WebView, defineSurfaces } from '@maestro/extensions'

/**
 * plugin.json:
 *   "capabilities": ["files", "dialogs", "render", "context"],
 *   "surfaces": [{ "id": "default", "title": "Design", "icon": "palette" }]
 * The provider must also implement Designer's fixed domain RPC methods in runtime.rpc.
 */
export function DesignerSurface() {
  return <Designer protocol={1} />
}

/**
 * plugin.json:
 *   "surfaces": [{ "id": "browser", "title": "Browser", "icon": "globe" }],
 *   "webviews": [{ "id": "browser", "title": "Browser" }]
 * resourceId names a declared webview, not a URL. The provider also exports
 * surfaces.browser = { picker, describePick } for the Pick tool.
 */
export function BrowserSurface() {
  return <WebView resourceId="browser" />
}

// Designer must be the root of its surface. WebView may also be composed; this recipe makes it
// the root so it uses the browser toolbar directly.
export const designerUI = defineSurfaces({ default: DesignerSurface })
export const browserUI = defineSurfaces({ browser: BrowserSurface })
