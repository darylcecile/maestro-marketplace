# Browser extension

[`extensions/browser`](../../extensions/browser) is the first-party Maestro browser extension. Maestro owns the browser view, input, capture and chat attachments; this package owns tool schemas, instructions, in-page snapshot/locator code, the Pick overlay and the pick label. See its [README](../../extensions/browser/README.md) for the host contract.

## Verification

Install the SDK tarball declared in `package.json` with `npm ci --ignore-scripts` in `extensions/browser`, then prepare the provider with `npm run build`. Run `groundwork verify browser-extension-build browser-extension-page` from the repository root.

- `browser-extension-build` runs the package's actual build script with a temporary output path, requires byte-identical output, checks bundler metadata for external imports, loads the exact bytes as data-URL ESM, and prints the SHA-256 that Maestro must pin. JSX and production settings come from that script; bundled CommonJS helpers are not external imports.
- `browser-extension-page` uses macOS Google Chrome (override with `CHROME_PATH`) in headless mode with a temporary profile. It runs the provider's in-page sources in an isolated world against [the fixture](../scripts/browser-extension/fixture.html), with a fake host that maps Maestro input events to CDP.

The fake host approximates Electron's `sendInputEvent`; it does not prove behaviour inside Maestro. Every provider change needs a new package commit, catalogue pin and Maestro digest pin.
