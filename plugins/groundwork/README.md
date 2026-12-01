# Groundwork

Groundwork turns a coding request into a change with inspectable evidence. This
Agent Plugins package includes the `groundwork` entry skill and upstream
`explore`, `explain`, `code-quality`, `implement` and `verify-work` skills, their
references, and the project verification CLI.

## Install and use

For local development, from the marketplace checkout:

```sh
copilot plugin install ./plugins/groundwork
```

Once this package has been published and pinned in the marketplace:

```sh
copilot plugin marketplace add darylcecile/maestro-marketplace
copilot plugin marketplace update maestro-marketplace
copilot plugin install groundwork@maestro-marketplace
```

In Maestro, refresh **Marketplace**, install **Groundwork**, assign it to an agent
and save. Its skills become available on the next activation. Existing skills
with the same names retain the host's normal precedence; inspect the effective
skill source if another Groundwork installation is already present.

Try:

> Use groundwork to understand this project, reuse its existing checks, and make
> this change with evidence for each requirement.

The skills use the client's existing file, shell and review/delegation tools.
Maestro executes CLI commands through its sandboxed `run_shell` tool. A read-only
discussion surface can use the guidance; creating metadata or running checks
requires a work surface with read, write and shell permissions.

## CLI prerequisites

- **Node.js 24+ or Bun**, plus **Git and Bash**, already available inside the
  selected execution environment. Project checks need their own toolchains.
- Read access to this **entire package directory**. Maestro's skill-resource
  read grant does not add a shell mount. In **Settings → Sandbox**, configure a
  narrow read-only mount for the installed Groundwork package when it is outside
  the workspace. Do not mount the whole Maestro data directory.
- A writable project and a persistent writable evidence directory **outside the
  project and installed package**. Configure that directory as a separate
  read/write sandbox mount and set `GROUNDWORK_STATE_HOME` to its runtime path.

Maestro's `mxc` backend uses host source paths; `unkernel` uses configured guest
mount targets and `/workspace`. The default `base` image is not a Node/Bun
toolchain. Check runtime availability through the configured sandbox before
running the CLI; a host installation alone does not establish guest availability.
Missing runtimes or mounts need explicit operator setup. The plugin does not
install dependencies, select a different sandbox or execute outside it.

On macOS, `/usr/bin/git` may be an Xcode/Command Line Tools launcher. The selected
Git executable and its supporting runtime must also be readable in the sandbox;
grant that toolchain directory read-only and use its `bin` directory on PATH.

From the **project root**, replacing these paths with the paths visible in that
execution environment:

```sh
export GROUNDWORK_STATE_HOME="/path/to/writable/groundwork-evidence"
GROUNDWORK_CLI="/path/to/groundwork/skills/verify-work/verify.mjs"
node "$GROUNDWORK_CLI" init
node "$GROUNDWORK_CLI" view guide
node "$GROUNDWORK_CLI" verify
node "$GROUNDWORK_CLI" view report RUN_ID
```

Use `bun` instead of `node` when Bun is the configured runtime. There is no build
step or global binary registration. In the bundled guidance, `groundwork ...`
means invoking this CLI with the selected runtime and its absolute path.
`init` creates/adopts project metadata; add a real project-owned check before
`verify`. Keep the run ID and inspect its saved `result.json`, `report.md` and
check evidence. See the [verification reference](skills/verify-work/references/verification.md)
for check definitions, plans, source comparison and receipts.

`publish pr` and `view pr` additionally need the `gh` CLI, existing authorized
GitHub credentials and permitted network access inside the execution environment.
Publishing remains an explicit action. Local verification needs neither a GitHub
login nor network access unless a project check does.

## Included scope

The CLI supports `init`, `verify`, `map`, `view guide`, `view report`, `view pr`
and `publish pr`, including migration, plans, comparisons and reusable receipts.
It preserves upstream's `0` passed, `1` failed and `2` inconclusive exit statuses.

This is the **CLI and workflow distribution**. The generated web portal and
its background server are omitted; saved evidence remains accessible through
the CLI and files. Upstream's optional Tuna skill needs a separate Tuna MCP
service and is omitted. The CI agent runner is a separate upstream integration.
Global `install`/`update` commands are replaced by the client's plugin lifecycle.

See [UPSTREAM.md](UPSTREAM.md) for the exact source revision, adaptations and
licensing status, and [WORKFLOW.md](WORKFLOW.md) for the full working loop.
