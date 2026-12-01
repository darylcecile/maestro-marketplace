---
name: groundwork
description: Use Groundwork to explore a project, implement a requested change, review it and return source-aware verification evidence. Entry point for the Groundwork workflow plugin.
---

# Groundwork

Give the user a small, suitable change and evidence for the requested outcome.

1. Use `explore` for nontrivial investigation, `explain` for explanations and
   `code-quality` when changing or reviewing code.
2. Use `implement` to carry out requested work. Preserve the project's conventions,
   running environment and scope. Use the host's existing tools and permission
   boundaries; delegation and model selection depend on what that host provides.
3. Use `verify-work` for project adoption and verification. Read its `plugin.md`
   before invoking the bundled CLI, especially in a sandbox. It defines the
   runtime, package mount and persistent evidence-directory requirements.
4. Reuse project checks or write the smallest suitable driver, finish a coherent
   implementation batch, then verify and inspect the evidence. Review the result
   against the original request.
5. Return each outcome as verified, failed or unverified, with the invocation's
   own run ID and evidence paths. Keep publication an explicit delivery action.

These are skills and a bundled CLI. Run the CLI through the host's normal shell
tool; installing this plugin does not add a `groundwork` executable to PATH.
If another installed skill has the same name, respect the host's effective source
and report a mismatch when it prevents using the packaged workflow.
