# Maestro Marketplace

A small, public catalogue of real agent skills and plugins. Packages can live in this repository or another public HTTPS Git repository, including GitHub, GitLab, Codeberg and self-hosted Git services. Catalogue entries point to their exact directory and commit.

## In Maestro

Open **Marketplace**, choose a skill, plugin or extension, and install it. Installed skills join your skill library. Assign a plugin or extension in the agent editor to activate it for that agent. Installing or uninstalling a package does not change agent grants; an uninstalled assigned package is reported as missing.

Maestro reads [`catalog.json`](catalog.json), keeps a last-good cache, and ships a bundled bootstrap for offline browsing. Refresh errors remain visible. GitHub installs download only the selected package's files. Other public HTTPS Git hosts use a shallow pinned fetch into a temporary bare repository, then copy only the selected package's regular files, including references and licenses. No checkout, hooks, submodules or package installation scripts are run. The temporary source is removed after installation. Packages stay in Maestro's application data directory, not personal skill directories. Extensions are Maestro-only packages with deeper host integration, such as an embedded browser surface. Maestro installs an extension only when it pins that entry's exact repository, path and provider SHA-256, so every provider change needs a Maestro update.

## In GitHub Copilot CLI

```sh
copilot plugin marketplace add darylcecile/maestro-marketplace
copilot plugin marketplace browse maestro-marketplace
copilot plugin install oc-harness@maestro-marketplace
copilot plugin install frontend-design@maestro-marketplace
copilot plugin install groundwork@maestro-marketplace
```

Copilot reads [`.github/plugin/marketplace.json`](.github/plugin/marketplace.json). This manifest lists plugins only; standalone skills belong in Maestro's catalogue. See the [official marketplace reference](https://docs.github.com/en/copilot/reference/cli-plugin-reference#marketplacejson).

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
