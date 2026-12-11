# Designer

A Design canvas for Maestro tasks, ported from [Pine](https://github.com/pmndre/pine)'s Design pane. It opens HTML
artboards and reference images side by side on one canvas. You can select and edit elements, change styles, layers
and CSS variables (tokens), pin notes for the agent, and export frames as PDF, PNG or a single HTML file. Edits are
written back into the HTML source.

The agent works with the same files through the `design` tool (`list`, `open`, `status`, `export`, `clear_pins`,
`close`) and its normal file and shell tools. The tool works whether or not the Design view is open.

## How the package works

This is an extension contract v3 package. It ships only its provider; Maestro draws the Design workspace.

- `plugin.json` declares one surface: `{ "id": "default", "title": "Design", "icon": "palette" }`. It declares no
  renderer module, stylesheet or frame.
- `runtime.ui.render` returns a one-element spec whose root is Maestro's host Designer specialist:

  ```json
  { "version": 1, "root": "designer", "elements": { "designer": { "type": "Designer", "props": { "protocol": 1 } } } }
  ```

- The specialist (canvas, inspector, toolbars, pan and zoom, pins, import and export) and the sandboxed artboard frame
  are built into Maestro (`src/renderer/extensions/designer/`). Artboard HTML is design content shown inside that
  frame's opaque-origin, offline boundary; it never becomes part of Maestro's interface.
- The specialist calls these provider RPC methods with fixed parameters and checks each response
  (`DesignerMethods` in Maestro's `src/shared/extension-designer.ts`): `design.get`, `design.set`, `workspaces`,
  `workspace`, `workspace.create`, `workspace.rename`, `workspace.delete`, `workspace.layout`, `frame.create`,
  `frame.write`, `frame.duplicate`, `frame.rename`, `frame.delete`, `importFile`, `importFolder`, `bundle`, `asset`,
  `exportHtml`, `exportFile`. Keep their names, parameters and result shapes when changing the provider.

Designs, view state, selection and pins live in the task's extension files, provider state and task context. They do
not depend on the package version.

## Build

```sh
npm ci
npm run check   # TypeScript
npm test        # domain tests
npm run build   # provider bundle, then bundle checks
```

Output: `io.github.darylcecile.maestro/provider.js` (no-import provider bundle).
