import { WebView, defineSurfaces } from '@maestro/extensions'

/** This TSX surface declares a WebView; Maestro owns the browser chrome and native page. */
function BrowserSurface() {
  return <WebView resourceId="browser" />
}

export const ui = defineSurfaces({ browser: BrowserSurface })
