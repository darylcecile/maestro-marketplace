# Pine extension delivery

## Package contract

The three first-party packages use exact IDs and names `designer`, `browser-use` and `computer-use`, at `plugins/{id}`. Catalogue kind is `extension`, even though the directory is named `plugins`. They require Maestro's v2 runtime and do not belong in the Copilot `.github/plugin/marketplace.json` manifest. The existing `maestro-browser` at `extensions/browser` keeps its own ID, source pin and v1 runtime.

Each package contains `plugin.json`, its built no-import provider at `io.github.darylcecile.maestro/provider.js`, declared renderer/frame/style assets where applicable, usage documentation and licence notices. Installation copies the selected package tree; it does not run npm, build scripts or lifecycle hooks. Required runtime assets must therefore be committed inside that tree. Keep build dependencies and temporary caches out of it.

Pine source provenance is `pmndre/pine@097a20a7fb20d004dc1c6c761caf700fa3ecec3f`, MIT, Copyright (c) 2026 Paul Henschel. Retain `LICENSE-PINE` and the package's `UPSTREAM.md` or `THIRD_PARTY_NOTICES.md`. Browser Use also carries the separate Playwright MCP licence. Package owners must preserve licences for bundled dependencies and fonts/assets, and mark source adaptations. The delivery check confirms presence and Pine attribution, not legal completeness or source parity.

## Local delivery check

Finish all package implementations and builds before running the shared check:

```sh
groundwork verify catalog pine-extension-delivery
```

`pine-extension-delivery` reads all three prospective package trees through Git's tracked and non-ignored untracked file lists. It checks v2 declarations, required built files and provenance, and Maestro's downloader limits (1,000 files, 50 MiB per package, 10 MiB per file). It writes `package-pins.json` to the run's evidence directory, including every installed file's SHA-256, the provider hash and the complete package hash. It collects failures across the three packages in one pass. No app, browser or service is launched.

This check does not build the packages, execute their providers, prove that all bundled imports/assets resolve, or exercise Maestro install/load/open and agent workflows. Those behaviours need the package/host checks and disposable app journeys owned by the parent implementation task. Keep their evidence separate from static delivery readiness.

The working-tree digest is provisional until the exact file list is committed. A removed tracked file is excluded; ignored dependencies/caches are excluded; symlinks and submodules are rejected. Selected `__pycache__` or `.pyc` files fail preparation before hashing; tracked files are never silently omitted from the digest. Inspect `package-pins.json` for unintended files before staging. Final hashes come from the actual committed Git blobs.

For isolated runtime verification before publication, select already-frozen packages and export their exact hashed bytes to a fresh fixture directory:

```sh
node .groundwork/scripts/pine-extension-delivery.mjs --working-tree \
  --package designer --package computer-use --export-fixture \
  --output .groundwork/tmp/pine-runtime-candidate
```

The export contains `packages/{id}` and `fixture-packages.json`, explicitly labelled `uncommitted-source-fixture`, with the checkout's actual `baseRevision` recorded separately from package content. Use a disposable `createMarketplace({dataDir, catalogUrl: fixtureURL, fetch: injectedTransport})`, whose deterministic transport serves these exact bytes, then call its normal `refresh` and `install` operations before launching the app with that `MAESTRO_DATA_DIR`. Fixture catalogue descriptions and evidence must identify the revision as a base reference, not a published package revision. Keep production catalogue data unchanged. The actual host-reviewed pins and ordinary inventory integrity checks remain active; no service injection or hash override is needed. Export refuses to overwrite an existing package fixture. Final publication still requires the separate real commit-based catalogue flow below.

## Prepare an immutable release

Commit and push only under the user's publication authorization. Preparation itself never stages, commits, pushes or edits the live catalogue.

1. Complete builds, source/licence review, scoped checks and actual host journeys. Review the intended package file lists, then create the package commit (A) with all three package trees and shared delivery metadata.
2. Obtain A's complete SHA with `git rev-parse HEAD`. Generate from that actual SHA:

   ```sh
   node .groundwork/scripts/pine-extension-delivery.mjs --revision "$PACKAGE_COMMIT" --output .groundwork/tmp/pine-release
   ```

   Set `PACKAGE_COMMIT` to the full 40-character SHA of A. A branch, tag, uncommitted tree, shortened SHA or unrelated older commit cannot substitute for it. The script reads A's files using `git ls-tree`/`git cat-file`, with no checkout or package code execution. A commit must contain the complete packages to pass.
3. Inspect `catalog-candidate.json` and `package-pins.json`. Candidate entries use the exact repository, `plugins/{id}` path and A's full revision. Versions, authors and licence declarations come from the committed manifests. The existing catalogue entries, including `maestro-browser`, are preserved.
4. Coordinate with the Maestro runtime owner to record both provider and whole-package hashes in the reviewed allowlist, and update the host's bundled catalogue. Whole-package hashes cover manifest capabilities, provider, renderer/frame code and all assets/source/notices; provider-only pins do not cover the new executable renderer resources. The current installation receipt's hash detects later file changes but cannot replace a reviewed allowlist digest.
5. After review, copy the candidate over root `catalog.json`, update the README's preparation status to reflect the actual release state, and run `groundwork verify catalog` against the real candidate. Commit the catalogue update as B, pointing to A. Keeping the catalogue outside the package avoids a self-referencing hash.
6. Publish authorized commits through the agreed branch or PR workflow. Confirm anonymous access to the exact package commit/tree, built assets and licences. With a matching host version, exercise Marketplace refresh, installation, load and open for all three packages. A generated candidate or local commit alone is not public publication or an installation result.

Any package file change, including README/licence/source edits, changes its complete digest. Recompute from the final package commit and coordinate the matching host pins. Do not silently change a published revision's advertised bytes or substitute a new commit without updating the catalogue.

## Digest format

The preparation helper uses the same algorithm as Maestro's `src/main/marketplace/files.ts`: sort regular files by package-relative POSIX path, hash each file with SHA-256, then hash the concatenation of `path + NUL + lowercase file SHA-256 + newline`. The result is a digest of the complete installable package, not only its build output. Runtime receipts and writable task data live outside this tree.

The [release metadata](../config/pine-extensions.json) deliberately contains no marketplace revision. Only generation against a real package commit adds `source.revision` to candidate catalogue entries. No external audit claim is inferred from this local check.
