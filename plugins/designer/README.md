# Designer

A Design canvas for Maestro tasks, ported from [Pine](https://github.com/pmndre/pine)'s Design pane. It opens HTML
artboards and reference images side by side on one canvas. You can select and edit elements, change styles, layers
and CSS variables (tokens), pin notes for the agent, and export frames as PDF, PNG or a single HTML file. Edits are
written back into the HTML source.

The agent works with the same files through the `design` tool (`list`, `open`, `status`, `export`, `clear_pins`,
`close`) and its normal file and shell tools.

## Build

```sh
npm ci
npm run check   # TypeScript
npm test        # domain tests
npm run build   # renderer, artboard frame and provider, then bundle checks
```

Outputs: `dist/renderer/` (isolated renderer module + CSS), `dist/frame/` (sandboxed artboard document),
`io.github.darylcecile.maestro/provider.js` (no-import provider bundle).
