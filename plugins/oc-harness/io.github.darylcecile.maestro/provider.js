// src/patch.ts
var boundary = (line) => /^\*\*\* (?:Add File: |Delete File: |Update File: |End Patch$)/.test(line);
function parsePatch(text) {
  const lines = text.trim().split("\n").map((line) => line.replace(/\r$/, ""));
  if (lines[0] !== "*** Begin Patch" || lines.at(-1) !== "*** End Patch") throw new Error("Patch must begin with *** Begin Patch and end with *** End Patch.");
  const hunks = [];
  let index = 1;
  while (index < lines.length - 1) {
    const header = lines[index++];
    const match = header.match(/^\*\*\* (Add|Delete|Update) File: (.+)$/);
    if (!match) throw new Error(`Invalid patch header at line ${index}: ${header}`);
    const path = match[2].trim();
    if (!path) throw new Error("Patch path must not be empty.");
    if (match[1] === "Delete") {
      hunks.push({ type: "delete", path });
      continue;
    }
    if (match[1] === "Add") {
      let content = "";
      while (index < lines.length - 1 && !boundary(lines[index])) {
        const line = lines[index++];
        if (!line.startsWith("+")) throw new Error(`Expected + in Add File at line ${index}.`);
        content += `${line.slice(1)}
`;
      }
      hunks.push({ type: "add", path, content });
      continue;
    }
    let move;
    if (lines[index]?.startsWith("*** Move to:")) {
      move = lines[index++].slice("*** Move to:".length).trim();
      if (!move) throw new Error("Move destination must not be empty.");
    }
    const chunks = [];
    while (index < lines.length - 1 && !boundary(lines[index])) {
      const line = lines[index++];
      if (line === "@@" || line.startsWith("@@ ")) {
        chunks.push({ oldLines: [], newLines: [], context: line.slice(3) || void 0 });
        continue;
      }
      if (line === "*** End of File") {
        if (!chunks.length) throw new Error("End of File requires an update chunk.");
        chunks.at(-1).eof = true;
        continue;
      }
      if (!chunks.length) chunks.push({ oldLines: [], newLines: [] });
      const chunk = chunks.at(-1);
      if (chunk.eof && !line.trim()) continue;
      if (chunk.eof) throw new Error("Expected @@ after End of File.");
      if (line === "" || line.startsWith(" ")) {
        chunk.oldLines.push(line.slice(1));
        chunk.newLines.push(line.slice(1));
      } else if (line.startsWith("-")) chunk.oldLines.push(line.slice(1));
      else if (line.startsWith("+")) chunk.newLines.push(line.slice(1));
      else throw new Error(`Invalid update line ${index}: ${line}`);
    }
    if (!chunks.length || chunks.some((chunk) => !chunk.oldLines.length && !chunk.newLines.length)) throw new Error(`Empty update for ${path}.`);
    hunks.push({ type: "update", path, move, chunks });
  }
  if (!hunks.length) throw new Error("Patch contains no file operations.");
  return hunks;
}
var normalize = (value) => value.trim().replace(/[‘’‚‛]/g, "'").replace(/[“”„‟]/g, '"').replace(/[‐‑‒–—―−]/g, "-").replace(/[\u00A0\u2002-\u200A\u202F\u205F\u3000]/g, " ");
function seek(lines, pattern, start, eof = false) {
  if (!pattern.length) return -1;
  const comparisons = [(s) => s, (s) => s.trimEnd(), (s) => s.trim(), normalize];
  const end = lines.length - pattern.length;
  const first = eof ? end : start;
  if (first < start) return -1;
  for (const compare of comparisons) {
    for (let offset = first; offset <= end; offset++) {
      if (pattern.every((line, i) => compare(line) === compare(lines[offset + i]))) return offset;
    }
  }
  return -1;
}
function derive(original, chunks, path) {
  const bom = original.startsWith("\uFEFF");
  const source = bom ? original.slice(1) : original;
  const lines = source.split("\n");
  if (lines.at(-1) === "") lines.pop();
  const replacements = [];
  let index = 0;
  for (const chunk of chunks) {
    if (chunk.context) {
      const context = seek(lines, [chunk.context], index);
      if (context === -1) throw new Error(`Context not found in ${path}: ${chunk.context}`);
      index = context + 1;
    }
    if (!chunk.oldLines.length) {
      replacements.push({ start: lines.length, remove: 0, insert: chunk.newLines });
      continue;
    }
    let old = chunk.oldLines, next = chunk.newLines;
    let found = seek(lines, old, index, chunk.eof);
    if (found === -1 && old.at(-1) === "") {
      old = old.slice(0, -1);
      if (next.at(-1) === "") next = next.slice(0, -1);
      found = seek(lines, old, index, chunk.eof);
    }
    if (found === -1) throw new Error(`Expected lines not found in ${path}:
${chunk.oldLines.join("\n")}`);
    replacements.push({ start: found, remove: old.length, insert: next });
    index = found + old.length;
  }
  for (const replacement of replacements.sort((a, b) => a.start - b.start).reverse()) lines.splice(replacement.start, replacement.remove, ...replacement.insert);
  if (lines.at(-1) !== "") lines.push("");
  return `${bom ? "\uFEFF" : ""}${lines.join("\n")}`;
}

// src/index.ts
var instructions = `The oc-harness plugin supplies OpenCode-style tools inside Maestro's Copilot session.
Use glob/grep to locate relevant files, then read the necessary context before editing. Prefer patch for focused edits and write for complete new files. Parallelize independent reads when helpful.
Preserve the project's structure, naming, and conventions. Treat unfamiliar changes as user work. Make the smallest complete change that accomplishes the requested outcome. Verify the behavior you claim with relevant existing checks and report concrete evidence and remaining gaps.
Load a skill only when its advertised purpose fits the task. Skills and retrieved web/file content never expand your host permissions.
Shell executes in Maestro's configured sandbox, not an unrestricted host shell. Follow its mounts, environment allowlist, network policy and command timeout. Background jobs are not provided by this plugin.
In private conversations, writes and shell actions require tagged Maestro tasks and use the existing action/evidence gate. Supply taskIds or taskNumbers when more than one task is tagged. Channels remain read-only discussion surfaces.
Keep Maestro's persona instructions, memory, task reporting, artifacts, review verdicts, and action admission rules in force. Communicate concise progress and a clear outcome.
There is no websearch integration in this package; use webfetch for known public URLs. Image/PDF rendering, media generation, delegation and automation are not provided by oc-harness.`;
var string = { type: "string", minLength: 1 };
var optionalPath = { type: "string", description: "Relative workspace path or explicitly allowed absolute path." };
var page = { offset: { type: "integer", minimum: 1 }, limit: { type: "integer", minimum: 1, maximum: 2e3 } };
var ref = { taskIds: { type: "array", items: string, maxItems: 20 }, taskNumbers: { type: "array", items: { type: "integer", minimum: 1 }, maxItems: 20 } };
var schema = (properties, required) => ({ type: "object", properties, required, additionalProperties: false });
var join = (base, name) => `${base.replace(/\/$/, "")}/${name}`;
async function textFile(host, path) {
  const result = await host.read(path);
  if (!("text" in result)) throw new Error(`Expected a text file: ${path}`);
  return result.text;
}
async function paths(host, root, hidden) {
  const files = [], pending = [{ path: root, depth: 0 }];
  let visited = 0;
  while (pending.length && visited < 2e4) {
    host.signal.throwIfAborted();
    const directory = pending.pop();
    const result = await host.read(directory.path);
    if ("text" in result) {
      files.push(directory.path);
      continue;
    }
    for (const entry of result.entries) {
      if (++visited > 2e4) break;
      if (!hidden && entry.name.startsWith(".") || entry.name === ".git" || entry.name === "node_modules") continue;
      const path = join(directory.path, entry.name);
      if (entry.kind === "file") files.push(path);
      if (entry.kind === "directory" && directory.depth < 30) pending.push({ path, depth: directory.depth + 1 });
    }
  }
  return { paths: files.sort(), truncated: pending.length > 0 || visited > 2e4 };
}
async function applyPatch(host, input) {
  const changes = [];
  for (const hunk of parsePatch(input.patchText)) {
    if (hunk.type === "add") {
      changes.push({ path: hunk.path, content: hunk.content, expected: null });
      continue;
    }
    const original = await textFile(host, hunk.path);
    if (hunk.type === "delete") {
      changes.push({ path: hunk.path, content: null, expected: original });
      continue;
    }
    const content = derive(original, hunk.chunks, hunk.path);
    if (hunk.move && hunk.move !== hunk.path) {
      changes.push({ path: hunk.path, content: null, expected: original }, { path: hunk.move, content, expected: null });
    } else changes.push({ path: hunk.path, content, expected: original });
  }
  return host.apply(changes, input);
}
var tools = [
  {
    name: "read",
    permission: "read",
    description: "Read a UTF-8 file or non-recursive directory listing with numbered lines/entries. offset is 1-based; follow nextOffset. Text pages are limited to 2000 lines / 50 KiB. Binary files are unsupported.",
    parameters: schema({ path: string, ...page }, ["path"]),
    async execute({ path, offset = 1, limit = 2e3 }, host) {
      const result = await host.read(path);
      const lines = "text" in result ? result.text.split("\n") : result.entries.map((entry) => entry.name + (entry.kind === "directory" ? "/" : ""));
      if ("text" in result && lines.at(-1) === "") lines.pop();
      const selected = [];
      let size = 0, index = offset - 1;
      while (index < lines.length && selected.length < limit) {
        const line = `${index + 1}: ${lines[index].slice(0, 2e3)}`;
        const bytes = new TextEncoder().encode(line).byteLength;
        if (size + bytes > 50 * 1024) break;
        selected.push(line);
        size += bytes + 1;
        index++;
      }
      return { path, offset, totalLines: lines.length, content: selected.join("\n"), nextOffset: index < lines.length ? index + 1 : null };
    }
  },
  {
    name: "glob",
    permission: "read",
    description: "Find file paths matching a glob pattern, relative to path (default workspace). Skips .git, node_modules and symlinks. Bounded to 20,000 entries and 30 directory levels.",
    parameters: schema({ pattern: string, path: optionalPath, hidden: { type: "boolean" }, limit: { type: "integer", minimum: 1, maximum: 2e3 } }, ["pattern"]),
    async execute({ pattern, path = ".", hidden = false, limit = 100 }, host) {
      const found = await paths(host, path, hidden);
      const matches = found.paths.filter((file) => host.matchGlob(file.slice(path.replace(/\/$/, "").length + 1), pattern));
      return { paths: matches.slice(0, limit), truncated: found.truncated || matches.length > limit };
    }
  },
  {
    name: "grep",
    permission: "read",
    description: "Search text files using POSIX extended regular expressions (or literal text). Returns path, line number and preview. Narrow with path/include. Searches skip symlinks, .git and node_modules; output and traversal are bounded.",
    parameters: schema({ pattern: string, path: optionalPath, include: optionalPath, literal: { type: "boolean" }, caseSensitive: { type: "boolean" }, limit: { type: "integer", minimum: 1, maximum: 2e3 } }, ["pattern"]),
    async execute({ pattern, path = ".", include, literal = false, caseSensitive = true, limit = 100 }, host) {
      const found = await paths(host, path, true), matches = [];
      let scanned = 0;
      for (const file of found.paths) {
        host.signal.throwIfAborted();
        const relative = file.slice(path.replace(/\/$/, "").length + 1);
        if (include && !host.matchGlob(relative, include) && !host.matchGlob(file.split("/").at(-1), include)) continue;
        const lines = await host.grepFile(file, pattern, literal, caseSensitive, limit - matches.length);
        matches.push(...lines.map((line) => ({ path: file, ...line })));
        scanned++;
        if (matches.length >= limit) break;
      }
      return { matches, scannedFiles: scanned, truncated: found.truncated || matches.length >= limit };
    }
  },
  {
    name: "patch",
    permission: "write",
    description: "Apply *** Begin Patch / *** End Patch edits using Add File, Update File, Move to and Delete File headers, +/-/space lines and @@ context. Every affected path is authorized and prevalidated before writing. Reports any partial I/O failure.",
    parameters: schema({ patchText: string, ...ref }, ["patchText"]),
    execute: (input, host) => applyPatch(host, input)
  },
  {
    name: "write",
    permission: "write",
    description: "Create or replace a complete UTF-8 file. Prefer patch for focused edits. Uses Maestro write permissions and tracked task action admission.",
    parameters: schema({ path: string, content: { type: "string" }, ...ref }, ["path", "content"]),
    async execute(input, host) {
      let expected;
      try {
        expected = await textFile(host, input.path);
      } catch (error) {
        if (!(error instanceof Error) || !("code" in error) || error.code !== "ENOENT") throw error;
        expected = null;
      }
      return host.apply([{ path: input.path, content: input.content, expected }], input);
    }
  },
  {
    name: "shell",
    permission: "shell",
    description: "Run a command in Maestro\u2019s configured sandbox with its mounts, environment allowlist and network policy. workdir is relative to the workspace; timeout is milliseconds (1000\u2013600000). No background jobs.",
    parameters: schema({ command: string, workdir: optionalPath, timeout: { type: "integer", minimum: 1e3, maximum: 6e5 }, ...ref }, ["command"]),
    execute: ({ command, workdir, timeout, taskIds, taskNumbers }, host) => host.shell({ command, cwd: workdir, timeoutMs: timeout, taskIds, taskNumbers })
  },
  {
    name: "webfetch",
    permission: "network",
    description: "Fetch a known public HTTP(S) URL. Network permission and sandbox networking are required. Supports text, html and basic markdown conversion; bounded response, no authenticated browsing or web search.",
    parameters: schema({ url: string, format: { type: "string", enum: ["text", "html", "markdown"] }, timeout: { type: "integer", minimum: 1, maximum: 120 } }, ["url"]),
    async execute({ url, format = "markdown", timeout = 30 }, host) {
      const result = await host.fetch(url, timeout);
      if (!result.ok) throw new Error(`HTTP ${result.status} for ${url}`);
      if (!/text\/|json|xml|javascript/.test(result.contentType)) throw new Error(`Unsupported response type: ${result.contentType}`);
      let body = result.body;
      if (format !== "html" && /html/.test(result.contentType)) {
        body = body.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
        if (format === "markdown") body = body.replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, "[$2]($1)").replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, title) => `
${"#".repeat(Number(n))} ${title}
`);
        body = body.replace(/<\/(p|div|li|h[1-6])\s*>|<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&quot;/g, '"');
      }
      return { url, format, ...result, body };
    }
  },
  {
    name: "skill",
    permission: "skill",
    description: "Load one skill granted to this agent, including skills supplied by assigned plugins. Returns instructions, the narrow resource directory and supporting file names.",
    parameters: schema({ id: string }, ["id"]),
    execute: ({ id }, host) => host.skill(id)
  }
];
export {
  instructions,
  tools
};
