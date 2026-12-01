---
name: oc-harness
description: Use the oc-harness core file, search, patch, sandbox shell and public web tools when doing engineering work in Maestro.
---

# oc-harness tools

Use `glob` to find paths, `grep` to locate content, and `read` to inspect numbered pages. `read.offset` is one-based; follow `nextOffset`. Searches are bounded and omit symlinks, `.git` and `node_modules`.

Prefer `patch` for focused edits. A patch starts with `*** Begin Patch`, contains `*** Add File: path`, `*** Update File: path` or `*** Delete File: path`, and ends with `*** End Patch`. Updates use `@@` context and space/`-`/`+` lines; a move adds `*** Move to: new-path` after its Update header. Use `write` for a complete new file.

`shell` runs in the configured Maestro sandbox. Use `workdir` rather than `cd`; commands time out and do not become background jobs. Private conversations require tagged tasks for engineering actions. When several tasks are tagged, supply `taskIds` or `taskNumbers`.

`webfetch` retrieves known public URLs. It is not web search, authenticated browsing or a binary downloader. `skill` loads only granted instructions and resources; loading a skill never grants shell, write or network permissions.

Keep using Maestro reporting, artifacts, review verdicts and persona tools. Check the actual changed behavior, preserve existing user work and state what the evidence demonstrates.
