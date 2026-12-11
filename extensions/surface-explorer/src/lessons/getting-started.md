## Install and build

1. Add the SDK and its matching React version. Third-party packages use the immutable public tarball:

   ```sh
   npm install --save-dev "https://raw.githubusercontent.com/darylcecile/maestro-marketplace/802ad80121bc3dee08ad761a96d81f9212a8345a/sdk/maestro-extensions-0.1.0.tgz" react@19.3.1 @types/react esbuild
   ```

2. Write surfaces as `.tsx` React function components. Use `"jsx": "react-jsx"` in `tsconfig.json`.
3. Bundle everything, including React and the SDK, into one ESM file with no imports. For this package, run `npm run build`. Its `scripts/build.mjs` adds the `.md` text loader and the `?source` plugin that the lessons use. The plain `npx esbuild` command in the README works only for a starter package without these text imports.

## Declare and register

- `plugin.json` lists each surface under `extensions["io.github.darylcecile.maestro"].surfaces` with an `id`, `title` and host `icon`.
- `runtime.ui = defineSurfaces({ id: Component })` maps every declared id to a component.
- In this package, the provider maps `explorer` to the `Explorer` component. `Explorer` then shows the selected chapter, such as this `GettingStarted` lesson.
- Surface ids match `^[a-z][a-z0-9-]{0,63}$`.
- Request only the capabilities you use. This package requests `dialogs`, for the FileField example only.

## Open and close

`host.view.open(id)` shows a surface. `host.view.close(id)` hides it. Hiding keeps the surface's React state. Inside a callback, these calls queue a request; the host confirms the change afterwards.

The provider also exports `instructions` and `tools` for agents. Surface Explorer has no tools.
