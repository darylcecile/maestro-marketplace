# Pine extension delivery

## Package contract

The existing delivery helper covers four first-party extensions. Catalogue kind is `extension`; none belongs in Copilot's `.github/plugin/marketplace.json` manifest.

| Catalogue ID | Manifest name | Package path | Contract |
| --- | --- | --- | --- |
| `designer` | `designer` | `plugins/designer` | V3 named host-rendered Designer surface |
| `maestro-browser` | `browser` | `extensions/browser` | V3 named host WebView; catalogue display name Browser |
| `browser-use` | `browser-use` | `plugins/browser-use` | V2 headless external browser tools |
| `computer-use` | `computer-use` | `plugins/computer-use` | V2 headless native desktop tools |

The [release metadata](../config/pine-extensions.json) explicitly records each source path and expected API version. `maestro-browser` must not become `plugins/maestro-browser` or change the manifest name to its catalogue ID.

Each package contains `plugin.json`, its built no-import provider at `io.github.darylcecile.maestro/provider.js`, domain resources, usage documentation and licence notices. V3 declares named surfaces and cannot declare a package renderer. Maestro builds the UI bundle, active-root CSS and Designer artboard assets; the package does not carry an executable UI entry or style/frame declaration. Installation copies the selected package tree and does not run npm, build scripts or lifecycle hooks, so required provider/domain resources must be committed inside that tree. Keep build dependencies and temporary caches out of it.

Pine source provenance is `pmndre/pine@097a20a7fb20d004dc1c6c761caf700fa3ecec3f`, MIT, Copyright (c) 2026 Paul Henschel. Retain `LICENSE-PINE` and the package's `UPSTREAM.md` or `THIRD_PARTY_NOTICES.md`. Browser Use also carries the separate Playwright MCP licence. Package owners must preserve licences for bundled dependencies and fonts/assets, and mark source adaptations. The delivery check confirms presence and Pine attribution, not legal completeness or source parity.

That Pine requirement applies to Designer, Browser Use and Computer Use. The embedded Browser is original code with its own package-contained `LICENSE`; it does not acquire a Pine provenance requirement. The host Designer port independently retains the source attribution for the rendering code moved into Maestro.

## Local delivery check

Finish all package implementations and builds before running the shared check:

```sh
groundwork verify catalog pine-extension-delivery
```

For Designer source or SDK changes, install its declared dependencies with `npm ci --ignore-scripts` in `plugins/designer` and prepare its provider with `npm run build`. Include `designer-package` in the verification batch: it runs `npm run check`, `npm test` and the actual `npm run build`, checks the provider against the prepared bytes, and prints its SHA-256. Browser's equivalent build comparison is `browser-extension-build`.

Designer tests use the installed TypeScript compiler to emit TS/TSX and rewrite relative import extensions into a temporary directory, then run the existing Node test suite. The directory remains under package `node_modules` for normal dependency resolution and is removed after the run. Node's built-in TypeScript stripping alone does not support TSX.

`extension-sdk-consumer` installs the repository's SDK archive into a fresh consumer under the run's evidence directory. It checks public declarations with strict TypeScript and automatic TSX, confirms one React instance, bundles only installed consumer dependencies, and executes that bundle plus the prepared Designer/Browser providers through data URLs. It records the archive/provider hashes and bundler input/output metadata. This uses no sibling SDK source checkout or app instance.

`pine-extension-delivery` reads all four prospective package trees through Git's tracked and non-ignored untracked file lists. It checks each expected v2/v3 provider declaration, named-surface presence and absence of a renderer on v3, required builds/docs/licences/provenance, and Maestro's downloader limits (1,000 files, 50 MiB per package, 10 MiB per file). It writes `package-pins.json` to the run's evidence directory, including API version, every installed file's SHA-256, the provider hash and the complete package hash. It collects failures across the selected packages in one pass. No app, browser or service is launched.

This check does not build the packages, execute their providers, prove that all bundled imports/assets resolve, or exercise Maestro install/load/open and agent workflows. Those behaviours need the package/host checks and disposable app journeys owned by the parent implementation task. Keep their evidence separate from static delivery readiness.

The working-tree digest is provisional until the exact file list is committed. A removed tracked file is excluded; ignored dependencies/caches are excluded; symlinks and submodules are rejected. Selected `__pycache__` or `.pyc` files fail preparation before hashing; tracked files are never silently omitted from the digest. Inspect `package-pins.json` for unintended files before staging. Final hashes come from the actual committed Git blobs.

For isolated runtime verification before publication, select already-frozen packages and export their exact hashed bytes to a fresh fixture directory:

```sh
node .groundwork/scripts/pine-extension-delivery.mjs --working-tree \
  --package designer --package maestro-browser --export-fixture \
  --output .groundwork/tmp/pine-runtime-candidate
```

The export contains `packages/{id}` and `fixture-packages.json`, explicitly labelled `uncommitted-source-fixture`, with the checkout's actual `baseRevision` recorded separately from package content. Use a disposable `createMarketplace({dataDir, catalogUrl: fixtureURL, fetch: injectedTransport})`, whose deterministic transport serves these exact bytes, then call its normal `refresh` and `install` operations before launching the app with that `MAESTRO_DATA_DIR`. Fixture catalogue descriptions and evidence must identify the revision as a base reference, not a published package revision. Keep production catalogue data unchanged. The actual host-reviewed pins and ordinary inventory integrity checks remain active; no service injection or hash override is needed. Export refuses to overwrite an existing package fixture. Final publication still requires the separate real commit-based catalogue flow below.

## Prepare an immutable release

Commit and push only under the user's publication authorization. Preparation itself never stages, commits, pushes or edits the live catalogue.

1. Complete builds, source/licence review, scoped checks and actual host journeys. Review the intended package file lists, then create the package commit (A) with all four package trees and shared delivery metadata. New v3 UI needs the matching host build; Browser Use and Computer Use keep their v2 declarations and behavior.
2. Obtain A's complete SHA with `git rev-parse HEAD`. Generate from that actual SHA:

   ```sh
   node .groundwork/scripts/pine-extension-delivery.mjs --revision "$PACKAGE_COMMIT" --output .groundwork/tmp/pine-release
   ```

   Set `PACKAGE_COMMIT` to the full 40-character SHA of A. A branch, tag, uncommitted tree, shortened SHA or unrelated older commit cannot substitute for it. The script reads A's files using `git ls-tree`/`git cat-file`, with no checkout or package code execution. A commit must contain the complete packages to pass.
3. Inspect `catalog-candidate.json` and `package-pins.json`. Candidate entries use the exact repository, explicit metadata path and A's full revision. Versions, authors and licence declarations come from the committed manifests. The four matching catalogue IDs are replaced; every other catalogue entry is preserved. Browser remains ID `maestro-browser`, display name Browser and path `extensions/browser`.
4. Coordinate with the Maestro runtime owner to record paired API/provider/whole-package releases in the reviewed allowlist and update the host's bundled catalogue. Retain the exact old v2 tuples and v1 Browser compatibility. Whole-package hashes cover manifests, providers and every domain asset/source/notice; host UI assets belong to the Maestro build. Receipt integrity detects later modifications but cannot replace the reviewed digest. The compatible host must ship before or with v3 catalogue activation.
5. After review, copy the candidate over root `catalog.json`, update the README's preparation status to reflect the actual release state, and run `groundwork verify catalog` against the real candidate. Commit the catalogue update as B, pointing to A. Keeping the catalogue outside the package avoids a self-referencing hash.
6. Publish authorized commits through the agreed branch or PR workflow. Confirm anonymous access to the exact package commit/tree, built assets and licences. With a matching host version, exercise Marketplace refresh/installation and each package's actual entrypoint: Designer and Browser surfaces, headless Browser Use and Computer Use tools/settings. A generated candidate or local commit alone is not public publication or an installation result.

Any package file change, including README/licence/source edits, changes its complete digest. Recompute from the final package commit and coordinate the matching host pins. Do not silently change a published revision's advertised bytes or substitute a new commit without updating the catalogue.

Catalogue refresh updates metadata only, and `install(existing)` returns an intact installation unchanged. A new host preserves exact previously reviewed installations on restart. Normal owner uninstall/reinstall selects the new surface package while retaining task files, settings and task/thread context. Exercise that rollout in isolated fixtures; do not rewrite receipts, reset user data or add an automatic updater. The old v2 renderer remains explicitly legacy, not host-rendered v3.

## Surface Explorer delivery

Surface Explorer uses the same helper with its own [release metadata](../config/surface-explorer.json). The `--config` option selects that file instead of the default four-package release set. After implementation and package freeze, include `surface-explorer-delivery` in the coordinated Groundwork verification batch. It performs only the static package checks described above; component behavior, build reproducibility and visual review need their own evidence.

`surface-explorer-build` runs the package's TypeScript check and rebuilds into the evidence directory, compares the output with the prepared provider, reuses the Browser bundle check for no-import metadata/data-URL loading, and checks package-contained inputs, one React instance and all three initial named snapshots using a controlled host. It records static public author-reference destinations without fetching them. Typecheck and build failures are collected together; this check does not exercise actual UI or durable state. Run the bounded static batch with `groundwork verify surface-explorer-build surface-explorer-delivery` after parent authorization.

For a frozen pre-publication fixture, use `--config .groundwork/config/surface-explorer.json --working-tree --export-fixture --output <fresh-directory>`. The fixture retains the same explicit uncommitted-source label and does not change the catalogue or host pins.

After authorized creation of the complete package commit, prepare its immutable catalogue candidate:

```sh
node .groundwork/scripts/pine-extension-delivery.mjs \
  --config .groundwork/config/surface-explorer.json \
  --revision "$PACKAGE_COMMIT" --output .groundwork/tmp/surface-explorer-release
```

`PACKAGE_COMMIT` must be the actual full SHA containing `extensions/surface-explorer`. This configuration changes only that catalogue ID in the generated candidate. Review its exact paired digests for Maestro's v3 host lane, add the same entry to the host bootstrap and publish through the two-commit flow above. A package README or source edit changes the package digest even if the provider bundle is unchanged.

## Digest format

The preparation helper uses the same algorithm as Maestro's `src/main/marketplace/files.ts`: sort regular files by package-relative POSIX path, hash each file with SHA-256, then hash the concatenation of `path + NUL + lowercase file SHA-256 + newline`. The result is a digest of the complete installable package, not only its build output. Runtime receipts and writable task data live outside this tree.

The [release metadata](../config/pine-extensions.json) deliberately contains no marketplace revision. Only generation against a real package commit adds `source.revision` to candidate catalogue entries. No external audit claim is inferred from this local check.
