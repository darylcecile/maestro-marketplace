// Domain checks for the behaviour Maestro adds around Pine's store: preimage-guarded saves, task-scoped state and
// pins, the agent tool's open/status/clear_pins flow, and folder import rules.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionContext, ExtensionFiles, ExtensionHost, ExtensionImportFile } from "../src/host/extensions.ts";
import { runtime, tools } from "../src/domain/provider.ts";
import { DesignConflictError, importDesignFolder, readDesignWorkspace, writeDesignFrame } from "../src/domain/store.ts";

const enc = new TextEncoder();
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);

/** In-memory stand-in for the host's scoped files API, including `expected` preimage checks. */
function memoryFiles(): ExtensionFiles & { data: Map<string, Uint8Array> } {
	const data = new Map<string, Uint8Array>();
	const dirs = new Set<string>([""]);
	const parent = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
	const mkdirs = (p: string) => {
		for (let d = p; d && !dirs.has(d); d = parent(d)) dirs.add(d);
	};
	return {
		data,
		root: "/host/task-data/t1/extensions/designer/files",
		workerRoot: "/extensions/designer",
		async read(p) {
			const v = data.get(p);
			if (!v) throw new Error(`ENOENT ${p}`);
			return v;
		},
		async write(p, bytes, options) {
			if (options && "expected" in options) {
				const cur = data.get(p);
				const ok = options.expected === null ? !cur : !!cur && !!options.expected && same(cur, options.expected);
				if (!ok) throw new Error(`conflict ${p}`);
			}
			mkdirs(parent(p));
			data.set(p, bytes);
		},
		async list(p = "") {
			const names = new Map<string, "file" | "directory">();
			const prefix = p ? `${p}/` : "";
			for (const f of data.keys()) if (f.startsWith(prefix) && !f.slice(prefix.length).includes("/")) names.set(f.slice(prefix.length), "file");
			for (const d of dirs) if (d && d.startsWith(prefix) && !d.slice(prefix.length).includes("/")) names.set(d.slice(prefix.length), "directory");
			return [...names].map(([name, kind]) => ({ name, kind, size: data.get(prefix + name)?.length ?? 0, mtimeMs: 1 }));
		},
		async stat(p) {
			if (data.has(p)) return { kind: "file", size: data.get(p)!.length, mtimeMs: 1 };
			return dirs.has(p) ? { kind: "directory", size: 0, mtimeMs: 1 } : null;
		},
		async mkdir(p) {
			mkdirs(p);
		},
		async rename(from, to) {
			data.set(to, data.get(from)!);
			data.delete(from);
		},
		async remove(p) {
			for (const k of [...data.keys()]) if (k === p || k.startsWith(`${p}/`)) data.delete(k);
			for (const d of [...dirs]) if (d === p || d.startsWith(`${p}/`)) dirs.delete(d);
		},
	};
}

function fakeHost(imports: ExtensionImportFile[] = [], canWrite = true): ExtensionHost & { files: ReturnType<typeof memoryFiles>; events: string[]; saved: string[] } {
	const state = new Map<string, unknown>();
	let ctx: ExtensionContext = { selection: null, pins: [] };
	const events: string[] = [];
	const saved: string[] = [];
	return {
		canWrite,
		saved,
		artifacts: { save: async ({ name }) => (saved.push(name), { name, path: `/host/.artifacts/a1/${name}`, workerPath: `/extensions/designer/.artifacts/a1/${name}` }) },
		apiVersion: 3,
		task: { id: "t1" },
		extensionId: "designer",
		signal: new AbortController().signal,
		files: memoryFiles(),
		events,
		configuration: { get: async <T>() => ({}) as T },
		state: { get: async <T>(k: string) => state.get(k) as T | undefined, set: async (k, v) => void state.set(k, v) },
		emit: (name) => void events.push(name),
		view: { open: async () => void events.push("view.open"), close: async () => void events.push("view.close") },
		ui: { invalidate: () => void events.push("ui.invalidate") },
		context: {
			get: async () => ctx,
			set: async (c) => void (ctx = c),
			clearPins: async (ids) => void (ctx = { ...ctx, pins: ctx.pins.filter((p) => !ids.includes(p.pinId)) }),
		},
		dialogs: { chooseFolder: async () => null, chooseFiles: async () => [], saveFile: async () => false },
		importFiles: async () => imports,
		render: async () => new Uint8Array([1, 2, 3]),
		browser: { request: async () => undefined as never },
		desktop: { request: async () => undefined as never },
	};
}

test("a visual save refuses to overwrite a newer agent write", async () => {
	const host = fakeHost();
	await host.files.write("poster/index.html", enc.encode("<p>v1</p>"));
	await host.files.write("poster/workspace.json", enc.encode('{"name":"Poster","frames":[]}'));
	await writeDesignFrame(host.files, "poster", "index.html", "<p>v2</p>", "<p>v1</p>");
	await host.files.write("poster/index.html", enc.encode("<p>agent</p>"));
	await assert.rejects(writeDesignFrame(host.files, "poster", "index.html", "<p>v3</p>", "<p>v2</p>"), DesignConflictError);
	assert.equal(new TextDecoder().decode(host.files.data.get("poster/index.html")), "<p>agent</p>");
});

test("design tool opens a workspace, reports status with pins, and clears them", async () => {
	const host = fakeHost();
	const tool = tools[0];
	await host.files.write("flyer/index.html", enc.encode('<meta name="pine-artboard" content="794x1123" data-label="Flyer"><h1>Hi</h1>'));
	const opened = String(await tool.execute({ action: "open", workspace: "flyer", file: "index.html" }, { extension: host }));
	assert.match(opened, /Frames on canvas \(1\): index\.html \[html 794×1123\]/);
	assert.ok(host.events.includes("view.open"));

	await runtime.rpc["design.set"]({ pins: [{ id: "p1", file: "index.html", tag: "h1", selector: "h1", note: "Bigger", x: 1, y: 2, at: 5 }] }, host);
	assert.equal((await host.context.get()).pins[0].pinId, "p1");
	assert.match(String(await tool.execute({ action: "status" }, { extension: host })), /1\. \[p1\] index\.html — `h1` \(<h1>\): Bigger/);
	assert.match(String(await runtime.contextNote!(host)), /1 pinned annotation/);

	await tool.execute({ action: "clear_pins" }, { extension: host });
	assert.equal((await host.context.get()).pins.length, 0);
});

test("folder import requires a root index.html and skips dot and dependency folders", async () => {
	const missing = fakeHost([{ path: "site/page.html", bytes: enc.encode("<p/>") }]);
	await assert.rejects(importDesignFolder(missing, "/Users/me/site"), /must contain an index\.html/);

	const host = fakeHost([
		{ path: "index.html", bytes: enc.encode("<p>home</p>") },
		{ path: "css/site.css", bytes: enc.encode("p{}") },
		{ path: "node_modules/x/index.js", bytes: enc.encode("x") },
		{ path: ".git/HEAD", bytes: enc.encode("ref") },
	]);
	const ws = await importDesignFolder(host, "/Users/me/site");
	assert.equal(ws.slug, "site");
	assert.deepEqual(ws.frames.map((f) => f.file), ["index.html"]);
	assert.ok(host.files.data.has("site/css/site.css"));
	assert.ok(![...host.files.data.keys()].some((k) => k.includes("node_modules") || k.includes(".git")));
	assert.equal((await readDesignWorkspace(host.files, "site"))?.indexed, true);
});

test("a read-only worker can list, read status and export as an artifact, but not open", async () => {
	const host = fakeHost([], false);
	const tool = tools[0];
	await host.files.write("flyer/index.html", enc.encode("<h1>Hi</h1>"));
	const before = [...host.files.data.keys()];
	assert.match(String(await tool.execute({ action: "list" }, { extension: host })), /flyer/);
	await tool.execute({ action: "status" }, { extension: host });
	assert.deepEqual([...host.files.data.keys()], before);
	await assert.rejects(tool.execute({ action: "open", workspace: "flyer" }, { extension: host }), /read-only/);
	assert.match(String(await tool.execute({ action: "export", workspace: "flyer", format: "png" }, { extension: host })), /\.artifacts\/a1\/index\.png/);
	assert.deepEqual(host.saved, ["index.png"]);
	assert.deepEqual([...host.files.data.keys()], before);
});

test("pins keep their workspace through the host context and in the formatted post", async () => {
	const host = fakeHost();
	await runtime.rpc["design.set"]({ workspace: "a", pins: [{ id: "p1", workspace: "a", file: "index.html", tag: "h1", selector: "h1", note: "Line one\nLine <em>two</em> & more", x: 0, y: 0 }] }, host);
	await runtime.rpc["design.set"]({ workspace: "b" }, host);
	assert.equal((await host.context.get()).pins[0].file, "a/index.html");
	const state = (await runtime.rpc["design.get"]({}, host)) as { workspace: string; pins: { workspace?: string; file: string }[] };
	assert.deepEqual([state.workspace, state.pins[0].workspace, state.pins[0].file], ["b", "a", "index.html"]);
	const post = await runtime.formatPins!((await host.context.get()).pins, host);
	assert.match(post, /1\. `a\/index\.html` `h1` \(`<h1>`\) {2}\n {3}Note:\n {3}> Line one {2}\n {3}> Line \\<em>two\\<\/em> \\& more/);
});

test("the Design surface renders the host Designer specialist", async () => {
	const spec = await runtime.ui!.render("default", fakeHost());
	assert.equal(spec.version, 1);
	assert.equal(Object.keys(spec.elements).length, 1);
	const root = spec.elements[spec.root];
	assert.equal(root.type, "Designer");
	assert.equal(root.props.protocol, 1);
});
