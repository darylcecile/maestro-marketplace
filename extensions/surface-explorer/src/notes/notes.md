- `host.state.get(key)` and `host.state.set(key, value)` store JSON values for this task and extension. Every surface of the extension shares them, and agent tools can use them too.
- React state ends when the logical surface is disposed or Maestro quits. Saved state belongs to the task: it survives restarts and is erased when the task is deleted. Uninstalling the extension disposes its React root but keeps this task's saved state, so a reinstall can read it again.
- The load effect sets `active = false` in its cleanup. A late result from an old load, or from a disposed surface, is ignored. The cleanup never sets state.
- **Retry** and **Reload** change `attempt`, which reruns the effect.
- `submitting` shows progress and blocks a second save. Save errors keep your draft and say what failed.
- Hiding this surface keeps the draft, even if it is unsaved.

Use `host.files` for documents the user owns, and pass the expected previous content when edits might conflict.
