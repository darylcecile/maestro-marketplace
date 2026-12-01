# Upstream provenance

- Repository: https://github.com/darylcecile/groundwork
- Package: `@darylcecile/groundwork`, version `0.1.0`
- Commit: `c0014b2da3d4ba6f74e29d441687d0364bb612a5`
- Source: https://github.com/darylcecile/groundwork/tree/c0014b2da3d4ba6f74e29d441687d0364bb612a5
- License: no license file or package license declaration exists at this revision.
  No upstream license grant is inferred from this marketplace's MIT license.
  The integration is published at the repository owner's request. Original
  packaging material (`plugin.json`, `README.md`, this provenance,
  `skills/groundwork/SKILL.md` and `skills/verify-work/plugin.md`) uses the
  marketplace's MIT license, retained as `LICENSE.integration`. Copied and adapted
  upstream material retains its undeclared licensing status.

## Included source

- `skills/{code-quality,explain,explore,implement,verify-work}/`: all upstream
  skill files and references, retaining their relative layout.
- `lib/*.mjs`, except `distribution.mjs` and `portal.mjs`: unchanged runtime
  modules for project metadata, checks, source identity, receipts, reports and
  GitHub publication. Their relative imports and receipt engine inputs are intact.
- `WORKFLOW.md`: unchanged upstream workflow documentation.

## Package adaptations

- `plugin.json`, `README.md`, this provenance and `skills/groundwork/SKILL.md` add the
  portable package metadata and entry guidance.
- `skills/verify-work/verify.mjs` keeps upstream project commands and execution
  logic. Its shebang selects Node; global installation/update and portal startup
  code are removed for a client-managed CLI package. Their unused runtime
  modules, npm package metadata and generated portal assets are omitted.
- `skills/verify-work/plugin.md` documents the existing shell-tool execution
  contract, runtime paths and evidence mounts. `verify-work/SKILL.md` points to
  it and names Node/Bun invocation explicitly.
- `implement/SKILL.md` uses the already installed plugin skills instead of
  installing personal skills globally. Its delegation/model guidance respects
  the client's available capabilities. `explore/SKILL.md` directs CLI use through
  the packaged `verify-work` instructions.
- The optional `skills/tuna/`, CI agent runner and development-only files are
  omitted; their external services and toolchains are not plugin dependencies.

## Updating

Review the pinned upstream diff, copy the same runtime and skill/reference paths,
then reapply these bounded package adaptations. Preserve new required imports and
resources and any new upstream license declaration. Exercise a fresh fixture's
`init → view guide → map → verify → view report` flow with the supported runtime,
and validate the portable manifest with Maestro's existing resolver.

Commit the complete package first. Use that actual commit in the Maestro catalogue
and Copilot marketplace entry in a second commit; publish both before advertising
public installation. A local uncommitted directory is not a remote source pin.
