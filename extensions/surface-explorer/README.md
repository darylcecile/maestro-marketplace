# Surface Explorer

A working reference for Maestro extension authors. It shows each native component next to the React TSX source that produced it, and explains how to declare and build extension surfaces.

Install it from Maestro's Marketplace, then open **Surface Explorer** in a task. It has three surfaces:

| Surface | What it shows |
| --- | --- |
| **Surface Explorer** (`explorer`) | Choose a chapter, then switch between **Demo**, **Source** and **Notes**. Chapters: Getting started, Layout, Collections, Content, Forms, Actions and feedback, Designer and WebView. |
| **Lifecycle** (`lifecycle`) | Host-confirmed status and lifecycle events, and a count that survives hiding the surface and moving it. |
| **Saved Notes** (`notes`) | A note loaded and saved with `host.state`, with loading, saving, error and retry states. |

All 35 general-purpose components are live. Designer and WebView each need their own manifest declarations and provider contract, so the last chapter links to their complete packages instead.

The extension has no agent tools. It asks for one capability, `dialogs`, used only by the FileField example. That example counts the file tokens you choose. It does not read the files.

## How it works

You write surfaces as ordinary React 19 function components with `@maestro/extensions`. Hooks, effects, your own components and callbacks work normally. The provider runs your React code and sends Maestro a tree of SDK components. Maestro validates that tree and draws it with its own native controls, so your surface matches the app. HTML elements, CSS, `style` and `className` are not supported.

## Build your own

The steps below make a self-contained extension with one surface. Surface Explorer's own files follow the same layout.

### 1. Install

```sh
npm init -y
npm install --save-dev \
  "https://raw.githubusercontent.com/darylcecile/maestro-marketplace/802ad80121bc3dee08ad761a96d81f9212a8345a/sdk/maestro-extensions-0.1.0.tgz" \
  react@19.3.1 @types/react@19.3.3 esbuild@0.28.2 typescript
```

Set `"type": "module"` in `package.json`. In `tsconfig.json`, use `"jsx": "react-jsx"`, `"moduleResolution": "bundler"` and `"strict": true`.

### 2. Declare the surface in `plugin.json`

```json
{
  "name": "hello",
  "version": "1.0.0",
  "description": "A hello surface.",
  "extensions": {
    "io.github.darylcecile.maestro": {
      "apiVersion": 3,
      "provider": "./io.github.darylcecile.maestro/provider.js",
      "capabilities": [],
      "surfaces": [{ "id": "hello", "title": "Hello", "icon": "info" }]
    }
  }
}
```

- `id` matches `^[a-z][a-z0-9-]{0,63}$` and is unique in the package.
- `icon` is a name from Maestro's fixed icon set, such as `compass`, `layers`, `file`, `list` or `settings`.
- `capabilities` lists only what you use: `files`, `dialogs`, `render`, `context`, `browser`, `desktop`. `host.state` needs no capability.

### 3. Write the provider, `src/provider.tsx`

```tsx
import { useState } from 'react'
import { Action, Section, Text, defineSurfaces } from '@maestro/extensions'

function Hello() {
  const [count, setCount] = useState(0)
  return (
    <Section title="Hello" actions={<Action label="Add one" icon="plus" onAction={() => setCount(n => n + 1)} />}>
      <Text text={`Clicked ${count} times.`} />
    </Section>
  )
}

export const instructions = 'The Hello surface counts clicks.'
export const tools: unknown[] = []
export const runtime = { rpc: {}, ui: defineSurfaces({ hello: Hello }) }
```

Every surface id in `plugin.json` needs a component in `defineSurfaces`.

### 4. Bundle

Bundle React and the SDK into one ESM file with no imports:

```sh
npx esbuild src/provider.tsx --bundle --platform=neutral --format=esm --target=es2024 \
  --jsx=automatic --define:process.env.NODE_ENV='"production"' \
  --outfile=io.github.darylcecile.maestro/provider.js
```

Do not mark React or the SDK as external. Publish `plugin.json`, the provider and any assets together. The marketplace can download and install any published package, but Maestro loads and runs a provider only when the current Maestro release has reviewed that exact package and provider. A new or changed package therefore needs a compatible Maestro release before it runs.

## Concepts

**Controlled components.** Inputs, selection, sorting, expansion, tabs and split sizes are controlled. Pass the value and update it in the callback, such as `onChange`, `onSelectionChange`, `onSortChange`, `onExpandedChange`, `onValueChange` or `onSizesChange`. Callbacks may be async.

**Named slots.** `children` is the default slot. Other slots are React-node props: Detail has `header`, `metadata`, `actions` and `footer`; Section and Form have `actions`; List, Table and Tree have `empty`; Empty and Error have `actions`.

**Placement and lifecycle.** A React root belongs to the logical surface: one task, extension and surface id. Hiding it, or moving it between the dock, expanded view and a window, keeps its state. Removing the task or extension, or quitting Maestro, disposes it. `useSurfaceStatus()` and `useSurfaceLifecycle()` report what the host confirmed. `host.view.open(id)` and `host.view.close(id)` show and hide surfaces.

**Persistence.** Keep data that must outlive the React root in `host.state` (small JSON values shared by the task's surfaces and tools) or `host.files` (task documents).

**Files.** FileField returns opaque tokens from the owner's native file dialog and needs `dialogs`. Reading the chosen files also needs `files` and `host.importFiles(token)`.

**Images.** `Image` `src` is a path inside your package, such as `assets/compass.svg`.

**Designer and WebView.** Designer must be the root of its surface. WebView can be the root or composed inside other components; as the root it uses Maestro's browser toolbar directly, and when composed it keeps the surface's frame. Designer needs `files`, `dialogs`, `render` and `context` plus Designer's provider methods. WebView needs a matching `webviews` declaration and picker exports. See the [Designer](https://github.com/darylcecile/maestro-marketplace/tree/802ad80121bc3dee08ad761a96d81f9212a8345a/plugins/designer) and [Browser](https://github.com/darylcecile/maestro-marketplace/tree/802ad80121bc3dee08ad761a96d81f9212a8345a/extensions/browser) packages.

## Source layout

| Path | Contents |
| --- | --- |
| `plugin.json` | Manifest with the three surfaces |
| `src/provider.ts` | `instructions`, `tools` and `runtime.ui` registration |
| `src/lessons/*.tsx` | One example per chapter, with notes in the matching `.md` file |
| `src/lifecycle/`, `src/notes/` | The Lifecycle and Saved Notes surfaces |
| `src/LessonPage.tsx` | The Demo, Source and Notes tabs |
| `scripts/build.mjs` | esbuild bundle, the `?source` text loader and the no-import check |
| `assets/compass.svg` | The image used by the Content chapter |

The **Source** tab shows the real example files. `import text from './file.tsx?source'` is a small esbuild plugin in `scripts/build.mjs` that imports a file's text, so the code shown always matches the code that runs.

## Develop

```sh
npm ci
npm run check   # TypeScript
npm run build   # writes io.github.darylcecile.maestro/provider.js
node scripts/build.mjs --outfile /tmp/provider.js --metafile /tmp/meta.json
```

The build fails if the bundle has any `import`. Use `--outfile` and `--metafile` to write the bundle and esbuild's metafile elsewhere, for example to compare a rebuild with the committed provider.

## License

MIT. The provider bundles third-party code listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
