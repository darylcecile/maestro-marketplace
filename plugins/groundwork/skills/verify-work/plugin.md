# Running the packaged CLI

The plugin ships its own `verify.mjs` and complete relative `../../lib/` runtime.
Keep the package directory intact. Every `groundwork ...` command in this skill
means `node "<verify-work-skill-directory>/verify.mjs" ...`, or the same command
with `bun` when Bun is the selected runtime. Resolve the actual installed skill
directory from the host's skill metadata; do not assume a global installation.

## Execution requirements

Use the host's existing shell execution tool from the **project root**. In
Maestro this is sandboxed `run_shell`, on a work surface with read, write and
shell permissions. Verify `node --version` (24+) or `bun --version`,
`git --version`, and `bash --version` in that same environment before the first
CLI command. Reuse a previously established runtime instead of checking every turn.

The shell environment must be able to read the entire package. Maestro's
skill-resource file-read permission is not a shell mount. If the package is
outside the workspace, the operator must configure its directory as a narrow
read-only mount. For `mxc`, use the host source path; for `unkernel`, use the
guest mount target. The default `base` image does not supply Node or Bun.
If a runtime or mount is missing, report the exact missing prerequisite. Do not
install a runtime, change the sandbox or fall back to host execution.

Set `GROUNDWORK_STATE_HOME` to an approved **persistent writable directory outside
the project and plugin**. Maestro needs a separate read/write mount for it; use
the runtime-visible path. Include this assignment in each shell call, since
separate calls need not share exported variables. This directory holds the run
records, logs, artifacts and receipts. Keep its mount available when reassessing
a run with `view report`.

```sh
GROUNDWORK_STATE_HOME="/path/to/evidence" node "/path/to/groundwork/skills/verify-work/verify.mjs" init
GROUNDWORK_STATE_HOME="/path/to/evidence" node "/path/to/groundwork/skills/verify-work/verify.mjs" verify
GROUNDWORK_STATE_HOME="/path/to/evidence" node "/path/to/groundwork/skills/verify-work/verify.mjs" view report RUN_ID
```

Add a real project-owned check after `init` and before `verify`. Preserve existing
metadata and follow the skill's migration workflow. Report the actual run ID and
inspect evidence using approved file tools or the same configured shell.

The plugin uses the client's installation/update lifecycle. It does not register
personal skills or start a portal. CLI reports and saved files provide the
verification record. `view pr` and `publish pr` require `gh`, existing credentials
and network access in the same environment; do not start an authentication flow
or publish without the user's delivery instruction.
