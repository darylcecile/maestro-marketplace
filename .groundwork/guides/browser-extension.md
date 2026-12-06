# Browser extension

[`extensions/browser`](../../extensions/browser) is the first-party Maestro browser extension. Maestro owns the browser view, input, capture and chat attachments; this package owns tool schemas, instructions, in-page snapshot/locator code, the Pick overlay and the pick label. See its [README](../../extensions/browser/README.md) for the host contract.

## Verification

Run `groundwork verify browser-extension-build browser-extension-page` from the repository root.

- `browser-extension-build` rebuilds the provider with the pinned esbuild and requires byte-identical output, no imports, and prints the SHA-256 that Maestro must pin.
- `browser-extension-page` uses macOS Google Chrome (override with `CHROME_PATH`) in headless mode with a temporary profile. It runs the provider's in-page sources in an isolated world against [the fixture](../scripts/browser-extension/fixture.html), with a fake host that maps Maestro input events to CDP.

The fake host approximates Electron's `sendInputEvent`; it does not prove behaviour inside Maestro. Every provider change needs a new package commit, catalogue pin and Maestro digest pin.
