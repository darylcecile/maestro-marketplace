# Maestro Marketplace

A small, public catalogue of real agent skills, plugins and extensions. Packages can live in this repository or another public HTTPS Git repository, including GitHub, GitLab, Codeberg and self-hosted Git services. Catalogue entries point to their exact directory and commit.

## In Maestro

Open **Marketplace**, choose a skill, plugin or extension, and install it. Installed skills join your skill library. Assign a plugin or extension in the agent editor to activate it for that agent. Installing or uninstalling a package does not change agent grants; an uninstalled assigned package is reported as missing.

Maestro reads [`catalog.json`](catalog.json), keeps a last-good cache, and ships a bundled bootstrap for offline browsing. Refresh errors remain visible. GitHub installs download only the selected package's files. Other public HTTPS Git hosts use a shallow pinned fetch into a temporary bare repository, then copy only the selected package's regular files, including references and licenses. No checkout, hooks, submodules or package installation scripts are run. The temporary source is removed after installation. Packages stay in Maestro's application data directory, not personal skill directories. Extensions are Maestro-only packages with deeper host integration, such as an embedded browser surface. Maestro executes a first-party provider only when its repository, package path and provider SHA-256 match the host's reviewed pins, so every provider change needs a Maestro update.

## First-party extensions

First-party extension source uses the contracts below. Catalogue entries select an immutable package commit, and Maestro must carry its exact reviewed package/provider pins. Designer, embedded Browser and Surface Explorer require a host with v3 surface support; Browser Use and Computer Use retain their headless v2 contract.

| Catalogue ID | Package | Contract and purpose |
| --- | --- | --- |
| `designer` | [`plugins/designer`](plugins/designer) | **V3:** host-owned complete HTML/image design canvas and inspector; provider-owned files, tools and structured context. |
| `maestro-browser` | [`extensions/browser`](extensions/browser) | **V3:** host WebView with the existing task browser, navigation and Pick. Manifest name remains `browser`; display name is Browser. |
| `surface-explorer` | [`extensions/surface-explorer`](extensions/surface-explorer) | **V3:** native component demos with TSX source, lifecycle and persistent notes; public surface-authoring and declaration guide. |
| `browser-use` | [`plugins/browser-use`](plugins/browser-use) | **V2, headless:** tools for the owner's installed Chrome, Brave or Edge through its browser companion. |
| `computer-use` | [`plugins/computer-use`](plugins/computer-use) | **V2, headless:** native desktop control within the worker's approved app. |

Each uses catalogue `kind: "extension"` and carries its reviewed provider build and licence notices. V3 manifests declare named `surfaces`; authors map them to React TSX components with `runtime.ui = defineSurfaces(...)` from `@maestro/extensions`. Components use normal hooks, local state, effects and typed callbacks. The SDK translates them into the validated host protocol; Maestro supplies the fixed UI bundle, UISDK controls and Designer/WebView specialists. Packages cannot declare a renderer entry, CSS, executable frame or custom HTML UI. Domain tools, files, context and exports remain in the provider and work with the UI closed.

Start with [Surface Explorer's public authoring guide and source](extensions/surface-explorer): it demonstrates 35 general-purpose components, lifecycle hooks and persisted state, and links complete Designer/WebView implementations. The [host authoring reference](https://github.com/darylcecile/maestro/blob/main/docs/extension-authoring.md) provides additional detail for readers with access to Maestro's private repository. The [first-party delivery guide](.groundwork/guides/pine-extension-delivery.md) covers the existing Designer, Browser, Browser Use and Computer Use release set.

A compatible host preserves exact previously reviewed v2 installations and the original v1 Browser adapter. Refresh changes catalogue metadata only; installing an intact existing package returns it unchanged. The owner's normal uninstall/reinstall selects the new package, retaining task files, extension settings and task/thread context. Host restart does not reset data, rewrite receipts or automatically update packages. This compatibility lane does not give the old package renderer the v3 host-rendering guarantee.

### Prepare first-party delivery

Surface Explorer uses the [same delivery helper with its own metadata](.groundwork/guides/pine-extension-delivery.md#surface-explorer-delivery). After its implementation and package freeze, include `surface-explorer-delivery` in the verification batch. Pass `--config .groundwork/config/surface-explorer.json` to prepare only this package's fixture or immutable release candidate.

For Designer, Browser, Browser Use and Computer Use, finish all four implementations and package builds before running `.groundwork/scripts/pine-extension-delivery.mjs --working-tree` to validate them and record provisional digests. `--package maestro-browser` selects the Browser catalogue identity; `--export-fixture` copies exact hashed bytes to a fresh isolated fixture directory. These operations do not publish or update the live catalogue.

For release, commit the complete package outputs as **A**, then pass A's actual full SHA to `--revision "$PACKAGE_COMMIT" --output <directory>`. Review the generated candidate, coordinate the host's paired pins and bootstrap, and commit the catalogue pointing to A as **B**. The compatible host must be available before or with v3 catalogue activation. Include `extensions/browser` as well as all three Pine-derived plugins; preserve all other catalogue entries. No branch name, guessed revision or working-tree digest is a release pin.

## In GitHub Copilot CLI

```sh
copilot plugin marketplace add darylcecile/maestro-marketplace
copilot plugin marketplace browse maestro-marketplace
copilot plugin install oc-harness@maestro-marketplace
copilot plugin install frontend-design@maestro-marketplace
copilot plugin install groundwork@maestro-marketplace
```

Copilot reads [`.github/plugin/marketplace.json`](.github/plugin/marketplace.json). This manifest lists portable plugins only; standalone skills and Maestro-only extensions belong in Maestro's catalogue. The first-party extensions above require Maestro and are not Copilot plugin listings. See the [official marketplace reference](https://docs.github.com/en/copilot/reference/cli-plugin-reference#marketplacejson).

[`oc-harness`](plugins/oc-harness) ships a portable instruction skill and Maestro-specific core tools. Other compatible clients can load its skill; its executable tools require Maestro's host adapter. Maestro activates them inside its existing Copilot sessions, with per-agent assignment and the host's permission/sandbox boundaries.

[`Browser`](extensions/browser) is a first-party Maestro extension. It gives task agents an embedded browser and lets you pick an element or area to attach to a chat. It is not listed for Copilot.

[`Groundwork`](plugins/groundwork) packages its exploration, implementation and
verification workflow with the project CLI and references. It uses the client's
existing shell tool and requires Node.js 24+ or Bun, Git, Bash, a readable package
mount and writable evidence storage in that execution environment. See its README
for installation and sandbox setup.

## Configure a source

Edit `catalog.json` using [`schema/catalog.schema.json`](schema/catalog.schema.json). A source is independent of where this catalogue is hosted:

```json
{
  "repository": "https://github.com/anthropics/skills",
  "path": "skills/frontend-design",
  "revision": "e4bb5d960d87126ff3b3a8af1a104b7db67560ba"
}
```

`repository` accepts GitHub's `owner/repo` shorthand or a public HTTPS Git repository URL, such as `https://gitlab.com/organization/agent-tools.git`. It must not include credentials. `path` is relative to that repository's root; an empty path selects the root. `revision` must be a full 40-character commit SHA. Non-GitHub installs require the system `git` command and a public repository that allows fetching the pinned commit. An unavailable source produces an explicit installation error.

For packages in this repository, commit the complete package before adding its catalogue entry, then pin the entry to that package commit in a second commit. A catalogue cannot pin to the SHA of its own not-yet-created commit. Branch names, tags and invented SHA values are not release pins.

When a package's license lives outside its directory, set `licensePath` to that repository-relative file; Maestro preserves it as `LICENSE.upstream` (with the original extension). References within the package remain intact. Selected packages containing symlinks or submodules are rejected. Keep required files inside the selected package tree.

Plugins can use the canonical [Agent Plugins](https://agent-plugins.org) root `plugin.json` and `skills/`/`mcp.json`, or a supported legacy Copilot manifest layout, including `.claude-plugin/plugin.json`. Maestro's catalogue `compatibility` describes the components that its current host supports; it is not an activation status or a security verdict. See the plugin's own README for its requirements.

For Copilot, add the plugin separately to `.github/plugin/marketplace.json`. Use a relative `source` for packages in this repository, or `{ "source": "github", "repo": "owner/repo", "sha": "<full commit SHA>", "path": "plugins/name" }` for external sources.

## Audits and provenance

[`AUDITS.md`](AUDITS.md) records the source of each attributed report. Audit records include provider, public report URL, reported verdict and assessment date when published. `assessedRevision` is omitted when the provider does not publish it. A pass at an unknown revision does **not** certify the pinned package. An empty `audits` array means no attributed report is recorded, not that the package is safe.

Maestro's deterministic local file/security inspection remains separate from external vendor audits. The [skills.sh API](https://skills.sh/docs/api) requires authenticated Vercel OIDC access; this catalogue uses public report links and needs no API credentials.

Each installation records its immutable source and a SHA-256 package digest. For each regular file, sorted lexicographically by POSIX-relative path, hash `path + NUL + SHA256(file bytes in lowercase hex) + newline` into the outer SHA-256. Receipts and plugin-writable `data/` live outside the hashed package. Uninstall removes that installation's files and data. This records the actual installed content; it is not an audit.

## License

This catalogue and original repository material are [MIT licensed](LICENSE). External listed packages remain in their upstream repositories and retain their upstream licenses. The bundled `oc-harness` package includes attributed OpenCode adaptations; see its [third-party notices](plugins/oc-harness/THIRD_PARTY_NOTICES.md) and [upstream provenance](plugins/oc-harness/UPSTREAM.md).

Bundled Groundwork source retains its [upstream licensing status](plugins/groundwork/UPSTREAM.md);
the catalogue's MIT license does not relicense it.

The three Pine-derived packages retain Pine's MIT notice (Copyright © 2026 Paul Henschel) from upstream commit `097a20a7fb20d004dc1c6c761caf700fa3ecec3f`. Each package carries `LICENSE-PINE` and its own provenance. Additional bundled source and assets retain their separate notices, including Playwright MCP's Apache-2.0 material in Browser Use. Review those package notices when redistributing a build.
