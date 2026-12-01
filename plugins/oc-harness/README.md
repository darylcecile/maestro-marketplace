# oc-harness

Install from Maestro's Marketplace, then assign **oc-harness** to an agent and
save the agent. Its next task or conversation activation receives the tools and
instructions. Existing in-flight turns continue. A missing or uninstalled assigned
plugin blocks future activation: reinstall it or remove its agent assignment.

## Capabilities

`read`, `glob`, `grep`, `patch`, `write`, `shell`, `webfetch`, and `skill` are real
tool definitions and implementations shipped in this package. The package owns
schemas, pagination, traversal, patch parsing/application planning, output
formatting and working instructions. Maestro supplies the narrow I/O capability
adapter in [src/host-api.ts](src/host-api.ts): protected-path/mount checks, bounded
reads and grep, preimage-checked writes, sandbox commands, public URL policy,
granted skills, cancellation and tracked engineering action admission.

Tools are offered only when the agent has their required permission. Discussion
channels offer read-only contributions. Existing Maestro tools remain available.
Supporting skill resources are readable without mounting the app's data directory.

Differences from OpenCode: text-only file reads (8 MiB file limit, 2000 lines /
50 KiB per page), POSIX ERE grep, bounded traversal, basic HTML-to-Markdown conversion,
and synchronous sandbox commands only. There is no websearch provider, media
generation, browser, automation, delegation, or OpenCode session engine.

## Package and host contract

`plugin.json` and `skills/` follow Agent Plugins 1.0.0. Other compatible clients
can load the portable skill. Executable tools use the client extension
`io.github.darylcecile.maestro` with API version 1 and the bundled
`io.github.darylcecile.maestro/provider.js`. A host must implement the capability
contract and register the exported `tools` and `instructions` inside its own
engine. This is not a generic arbitrary JavaScript extension loader: Maestro
accepts only its reviewed first-party repository/path and exact provider digest.

Build with Node and `npm install --ignore-scripts && npm run build` in this directory
(esbuild is pinned to 0.28.2). The committed distribution requires no installation
scripts or production dependencies. See [UPSTREAM.md](UPSTREAM.md) and
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for attribution and update policy.
