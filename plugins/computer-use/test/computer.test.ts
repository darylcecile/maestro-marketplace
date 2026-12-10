// Ported from Pine (https://github.com/pmndre/pine) test/computer.test.ts at commit
// 097a20a7fb20d004dc1c6c761caf700fa3ecec3f. MIT License, Copyright (c) 2026 Paul Henschel; see
// ../LICENSE-PINE. Pine's daemon/gate tests are not ported (the host owns approval); the stand-in
// helper is driven through the package's request transport and Pine's line client.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { answersHere, BUILDING, computer, grantText, type Node, outline, parseKeys, pickWindow, toScreen } from "../src/computer.ts";
import { helperClient, lines as splitLines } from "../src/helper-client.ts";
import { appTarget, toolAccess } from "../src/session.ts";

test("computer: a window becomes an outline a small model can read, with a reference on what can be used", () => {
	const window: Node = {
		role: "AXWindow",
		title: "Untitled",
		children: [
			{ role: "AXStaticText", value: "Untitled" },
			{ role: "AXButton", subrole: "AXCloseButton", ref: "e1", press: true },
			{
				role: "AXToolbar",
				children: [
					{ role: "AXGroup", children: [{ role: "AXButton", title: "Bold", ref: "e2", press: true, children: [{ role: "AXStaticText", value: "Bold" }] }] },
					{ role: "AXPopUpButton", desc: "Font", value: "Helvetica", ref: "e3", press: true },
					{ role: "AXCheckBox", title: "Wrap", value: 1, ref: "e4", press: true },
					{ role: "AXButton", title: "Send", ref: "e5", press: true, disabled: true },
				],
			},
			{ role: "AXScrollArea", children: [{ role: "AXTextArea", ref: "e6", edit: true, focused: true, value: "Dear Ada,\nthe figures are attached.\n", more: 120 }] },
			{ role: "AXTextField", subrole: "AXSearchField", ref: "e7", edit: true, placeholder: "Search" },
			{ role: "AXGroup", children: [{ role: "AXGroup" }] },
			{ role: "AXTable", children: [{ role: "AXRow", ref: "e8", selected: true, children: [{ role: "AXCell", children: [{ role: "AXStaticText", value: "notes.txt" }] }, { role: "AXCell", children: [{ role: "AXStaticText", value: "4 KB" }] }] }] },
		],
	};
	const text = outline(window);
	assert.equal(
		text,
		[
			"- close button [ref=e1]",
			"- toolbar",
			'  - button "Bold" [ref=e2]',
			'  - pop-up button "Font" [ref=e3]: "Helvetica"',
			'  - checkbox "Wrap" [ref=e4] (checked)',
			'  - button "Send" [ref=e5] (disabled)',
			"- text area [ref=e6] (focused), holds:",
			"    Dear Ada,",
			"    the figures are attached.",
			"    [120 more characters are not shown]",
			'- search field [ref=e7] (empty, shows "Search")',
			"- row [ref=e8] (selected)",
			'  - text "notes.txt"',
			'  - text "4 KB"',
		].join("\n"),
	);
	assert.ok(!text.includes("Untitled"), "the title bar says what the heading of the result says already");
	const long = outline({ role: "AXWindow", children: Array.from({ length: 400 }, (_, i) => ({ role: "AXButton", title: `Button number ${i}`, ref: `e${i}`, press: true })) }, 2000);
	assert.ok(long.length < 2300 && /\[cut: 3\d\d more lines\./.test(long), long.slice(-200));
	assert.equal(outline({ role: "AXWindow" }), "(the window is empty)");
});

test("computer: keys and shortcuts are read the way people write them", () => {
	assert.deepEqual(parseKeys("cmd+s"), [{ key: "s", mods: ["cmd"] }]);
	assert.deepEqual(parseKeys("Command+Shift+Z"), [{ key: "z", mods: ["cmd", "shift"] }]);
	assert.deepEqual(parseKeys("cmd+a delete, Enter"), [{ key: "a", mods: ["cmd"] }, { key: "delete", mods: [] }, { key: "return", mods: [] }]);
	assert.deepEqual(parseKeys("ctrl+option+Page_Down esc"), [{ key: "pagedown", mods: ["ctrl", "alt"] }, { key: "escape", mods: [] }]);
	assert.deepEqual(parseKeys("cmd++ ctrl+- +"), [{ key: "+", mods: ["cmd"] }, { key: "-", mods: ["ctrl"] }, { key: "+", mods: [] }]);
	assert.throws(() => parseKeys("hello"), /"hello" is not a key\..*To type text, use app_type/);
	assert.throws(() => parseKeys("hyper+s"), /"hyper" in "hyper\+s" is not a modifier key/);
	assert.throws(() => parseKeys(""), /Say which key/);
});

test("computer: a position in a picture becomes the right point on the screen", () => {
	// A Retina window, 800 by 600 points at 100, 50, sent as a picture of 1280 by 960 pixels.
	const retina = { width: 1280, height: 960, x: 100, y: 50, w: 800, h: 600 };
	assert.deepEqual(toScreen(retina, 0, 0), { x: 100.3, y: 50.3 });
	assert.deepEqual(toScreen(retina, 640, 480), { x: 500.3, y: 350.3 });
	assert.deepEqual(toScreen(retina, 1279, 959), { x: 899.7, y: 649.7 }, "the last pixel is still inside the window");
	// A second display to the left of the main one and above it: its points are negative.
	const second = { width: 1280, height: 800, x: -1920, y: -200, w: 1920, h: 1200 };
	assert.deepEqual(toScreen(second, 0, 0), { x: -1919.2, y: -199.2 });
	assert.deepEqual(toScreen(second, 640, 400), { x: -959.2, y: 400.8 });
	// A picture that is larger than what it shows (never made here, but a ratio is a ratio).
	assert.deepEqual(toScreen({ width: 200, height: 100, x: 0, y: 0, w: 100, h: 50 }, 100, 50), { x: 50.3, y: 25.3 });
});

test("computer: a window is found by its number or by a part of its title", () => {
	const windows = [{ index: 1, ref: "w1", title: "Untitled" }, { index: 2, ref: "w2", title: "Letter to Ada.rtf" }, { index: 3, ref: "w3", title: "ada", minimized: true }];
	assert.equal(pickWindow(windows, undefined), undefined, "nothing asked for: the front one");
	assert.equal(pickWindow(windows, "")?.ref, undefined);
	assert.equal(pickWindow(windows, 2)?.ref, "w2");
	assert.equal(pickWindow(windows, "2")?.ref, "w2");
	assert.equal(pickWindow(windows, "letter")?.ref, "w2");
	assert.equal(pickWindow(windows, "Ada")?.ref, "w3", "the whole title before a part of one");
	assert.throws(() => pickWindow(windows, "invoice"), /There is no window "invoice"\. The windows are: 1 "Untitled", 2 "Letter to Ada\.rtf", 3 "ada" \(minimized\)\./);
	assert.throws(() => pickWindow([], 1), /has no window open/);
});
const FAKE_HELPER = `
import fs from "node:fs";
import readline from "node:readline";
const [log, ...flags] = process.argv.slice(2);
const note = (line) => fs.appendFileSync(log, line + "\\n");
note("start");
const apps = { textedit: { name: "TextEdit", pid: 100, bundle: "com.apple.TextEdit" }, notes: { name: "Notes", pid: 200, bundle: "com.apple.Notes" }, terminal: { name: "Terminal", pid: 300, bundle: "com.apple.Terminal", host: !flags.includes("no-host") } };
// The Maestro app where the helper was started elsewhere: in the place of the terminal, and not the app pine runs in.
if (flags.includes("maestro-app")) { apps.maestro = { name: "Maestro", pid: 300, bundle: "com.maestro.desktop" }; delete apps.terminal; }
const windows = { 100: [{ index: 1, ref: "w1", title: "Untitled", main: true, x: 100, y: 50, w: 640, h: 400 }, { index: 2, ref: "w2", title: "Letter.rtf", x: 300, y: 300, w: 400, h: 300 }], 200: [{ index: 1, ref: "w3", title: "Notes", x: 1000, y: 0, w: 800, h: 600 }], 300: [{ index: 1, ref: "w4", title: "maestro", x: 0, y: 700, w: 800, h: 400 }], 400: [] };
const refs = { e2: 100, e3: 100, e9: 100, e20: 200, e30: 300, m11: 100, m12: 100, m14: 100 };
let text = "Hello";
let front = 0, moved = false;
const granted = (kind) => !flags.includes("no-" + kind) || fs.existsSync(log + ".granted");
const send = (m) => process.stdout.write(JSON.stringify(m) + "\\n");
readline.createInterface({ input: process.stdin }).on("line", (line) => {
	const m = JSON.parse(line);
	const ok = (r = {}) => send({ id: m.id, ok: true, ...r });
	const fail = (code, error = "") => send({ id: m.id, ok: false, code, error });
	const info = (a) => ({ host: false, hidden: false, ...a, front: front === a.pid });
	const input = ["at", "click", "drag", "scroll", "type", "key"].includes(m.cmd);
	if ((input || ["windows", "tree", "menu"].includes(m.cmd)) && !granted("access")) return fail("accessibility");
	switch (m.cmd) {
		case "status":
			if (m.ask) note("status ask=" + m.ask);
			return ok({ accessibility: granted("access"), screen: granted("screen"), host: flags.includes("no-host") ? undefined : info(apps.terminal), ...(flags.includes("windows") ? { system: "windows" } : {}) });
		case "apps":
			return ok({ accessibility: granted("access"), apps: Object.values(apps).map((a) => ({ ...info(a), ...(granted("access") ? { windows: windows[a.pid] } : {}) })), displays: [{ index: 1, x: 0, y: 0, w: 2560, h: 1440, main: true }, { index: 2, x: -1920, y: 0, w: 1920, h: 1080 }] });
		case "find": {
			const a = apps[String(m.app).toLowerCase()];
			return ok(a ? { running: true, ...info(a) } : { running: false });
		}
		case "open": {
			const key = String(m.app).toLowerCase();
			if (apps[key]) return ok({ ...info(apps[key]), launched: false });
			if (key !== "calculator") return fail("not_found", "Unable to find application named '" + m.app + "'");
			apps.calculator = { name: "Calculator", pid: 400, bundle: "com.apple.calculator" };
			note("open " + m.app);
			return ok({ ...info(apps.calculator), launched: true });
		}
		case "activate":
			note("activate " + m.pid + (m.ref ? " " + m.ref : ""));
			if (flags.includes("stuck")) return ok({ front: false });
			if (flags.includes("elevated") && m.pid === 100) return fail("elevated");
			front = m.pid;
			return ok({ front: true });
		case "windows":
			return ok({ windows: windows[m.pid] ?? [] });
		case "frame": {
			const w = Object.values(windows).flat().find((x) => x.ref === m.ref);
			if (!w || flags.includes("closed")) return fail("gone");
			return ok(moved ? { x: w.x + 500, y: w.y + 100, w: w.w, h: w.h } : { x: w.x, y: w.y, w: w.w, h: w.h });
		}
		case "tree": {
			const all = windows[m.pid] ?? [];
			const w = all[(m.window ?? 1) - 1];
			if (!w) return ok({ windows: all });
			const root = m.pid === 100
				? { role: "AXWindow", title: w.title, children: [{ role: "AXButton", title: "Bold", ref: "e3", press: true }, { role: "AXImage", desc: "Seal", ref: "e9", press: true }, { role: "AXScrollArea", children: [{ role: "AXTextArea", ref: "e2", edit: true, value: text }] }] }
				: { role: "AXWindow", title: w.title, children: [{ role: "AXButton", title: m.pid === 300 ? "Allow" : "New Note", ref: m.pid === 300 ? "e30" : "e20", press: true }] };
			return ok({ windows: all, window: w, root, cut: false });
		}
		case "whose":
			if (!refs[m.ref]) return fail("gone");
			return ok({ pid: refs[m.ref], role: m.ref.startsWith("m") ? "AXMenuItem" : m.ref === "e2" ? "AXTextArea" : m.ref === "e9" ? "AXImage" : "AXButton", title: { e3: "Bold", e9: "Seal", e20: "New Note", e30: "Allow" }[m.ref] });
		case "press":
			if (!refs[m.ref]) return fail("gone");
			if (m.ref === "e9") return ok({ done: false, x: 400, y: 200 });
			note("press " + m.ref);
			return ok({ done: true, ...(m.ref === "m12" ? { unsure: true } : {}) });
		case "set":
			if (flags.includes("typed-only")) return ok({ done: false, x: 400, y: 250 });
			note("set " + m.ref + " " + JSON.stringify(m.text));
			text = m.text;
			return ok({ done: true });
		case "menu":
			if (!m.ref) return ok({ items: [...(flags.includes("windows") ? [] : [{ ref: "m0", title: "Apple", submenu: true }]), { ref: "m1", title: "File", submenu: true }, { ref: "m2", title: "Format", submenu: true }] });
			if (m.ref === "m1") return ok({ items: [{ ref: "m11", title: "New", shortcut: "cmd+n" }, { ref: "m12", title: "Save…", shortcut: "cmd+s" }, { ref: "m13", title: "Open Recent", submenu: true }, { ref: "m14", title: "Revert To", disabled: true }] });
			if (m.ref === "m13") return ok({ items: [{ ref: "m131", title: "Letter.rtf" }] });
			return ok({ items: [{ ref: "m21", title: "Wrap to Page", mark: "✓" }] });
		case "at":
			return ok(m.x < 1000 ? { pid: 100, name: "TextEdit", role: "AXButton", title: "Bold", wpid: 100, wname: "TextEdit" } : { pid: 200, name: "Notes", role: "AXGroup", wpid: 200, wname: "Notes" });
		case "click":
			note("click " + m.x + "," + m.y + " " + m.button + " x" + m.count + (flags.includes("windows") ? " to=" + m.pid : ""));
			return ok();
		case "drag":
			note("drag " + m.x + "," + m.y + " to " + m.x2 + "," + m.y2);
			return ok();
		case "scroll":
			note("scroll " + m.x + "," + m.y + " dx=" + m.dx + " dy=" + m.dy);
			return ok();
		case "type":
			if (flags.includes("moved")) return fail("moved");
			note("type " + JSON.stringify(m.text) + " to=" + m.pid + " front=" + front);
			return ok();
		case "key":
			note("key " + [...m.mods, m.key].join("+") + " to=" + m.pid + " front=" + front);
			return ok();
		case "glow":
			if (flags.includes("log-glow")) note("glow pid=" + (m.pid ?? "") + (m.x !== undefined ? " " + m.x + "," + m.y : "") + " ms=" + m.ms);
			if (flags.includes("log-notice") && m.text) note("notice " + JSON.stringify(m.text) + " ms=" + m.noticeMs);
			return ok();
		case "shot": {
			if (!granted("screen")) return fail("screen");
			if (flags.includes("after-shot-moved") && (!flags.includes("menu-open") || front === m.pid)) moved = true;
			const file = m.dir + "/shot-" + Date.now() + ".jpg";
			const real = flags.find((f) => f.startsWith("picture="));
			if (real) fs.copyFileSync(real.slice(8), file);
			else fs.writeFileSync(file, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]));
			note("shot " + (m.ref ?? "display " + (m.display ?? 1)) + " edge=" + m.edge);
			if (m.ref) {
				const w = Object.values(windows).flat().find((x) => x.ref === m.ref);
				// A menu hangs out of the window, to the left and below: the picture is of that part of the screen.
				if (flags.includes("menu-open")) return front === m.pid ? ok({ file, width: (w.w + 40) * 2, height: (w.h + 100) * 2, x: w.x - 40, y: w.y, w: w.w + 40, h: w.h + 100, wx: w.x, wy: w.y, more: true }) : fail("behind");
				return ok({ file, width: w.w * 2, height: w.h * 2, x: w.x, y: w.y, w: w.w, h: w.h, wx: w.x, wy: w.y });
			}
			return (m.display ?? 1) === 2 ? ok({ file, width: 1280, height: 720, x: -1920, y: 0, w: 1920, h: 1080, display: 2, displays: 2 }) : ok({ file, width: 1280, height: 720, x: 0, y: 0, w: 2560, h: 1440, display: 1, displays: 2 });
		}
	}
	fail("failed", "unknown command " + m.cmd);
});
`;
/** What the host does around the helper: start it, answer "authorize", give "shot" a folder it owns and return the picture's bytes. */
function fakeHelper(t: { after(fn: () => void): void }, o: Record<string, unknown> = {}, ...flags: string[]) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "maestro-computer-test-"));
	const script = path.join(dir, "helper.mjs");
	const log = path.join(dir, "log.txt");
	const scratch = path.join(dir, "scratch");
	fs.mkdirSync(scratch);
	fs.writeFileSync(script, FAKE_HELPER);
	fs.writeFileSync(log, "");
	const client = helperClient(async () => {
		const child = spawn(process.execPath, [script, log, ...flags], { stdio: ["pipe", "pipe", "pipe"] });
		let tail = "";
		child.stderr.on("data", (d) => (tail = `${tail}${d}`.slice(-600)));
		return {
			send: (line) => child.stdin.write(`${line}\n`),
			onLine(each) {
				const split = splitLines(each);
				child.stdout.on("data", (d) => split.push(String(d)));
			},
			onExit: (done) => child.on("exit", () => done(tail)),
			kill: () => child.kill(),
		};
	});
	const authorized: string[] = [];
	const server = computer({ standIn: true, ...o } as any, {
		async request(cmd, params) {
			if (cmd === "authorize") {
				authorized.push(JSON.stringify(params));
				return {};
			}
			if (cmd !== "shot") return client.ask(cmd, params);
			const r = await client.ask(cmd, { ...params, dir: scratch });
			try {
				return { ...r, base64: fs.readFileSync(r.file).toString("base64") };
			} finally {
				fs.rmSync(r.file, { force: true });
			}
		},
	});
	t.after(() => (client.stop(), fs.rmSync(dir, { recursive: true, force: true })));
	const lines = () => fs.readFileSync(log, "utf8").trim().split("\n").filter(Boolean);
	return {
		log,
		scratch,
		lines,
		authorized,
		/** What reached the machine: everything but looking and bringing forward. */
		did: () => lines().filter((l) => !/^(start|activate|shot|status)/.test(l)),
		call: async (name: string, args: Record<string, unknown> = {}) => {
			const r = await server.call(name, args);
			return typeof r === "string" ? r : r.map((p) => (p.type === "text" ? p.text : `[${p.mimeType} ${p.data}]`)).join("\n");
		},
		fails: async (name: string, args: Record<string, unknown> = {}) => {
			try {
				await server.call(name, args);
			} catch (e) {
				return (e as Error).message;
			}
			throw new Error(`${name} ${JSON.stringify(args)} was expected to be refused`);
		},
		server,
	};
}

test("computer: by outline. An app's window is read as text and its controls are used by reference", async (t) => {
	const c = fakeHelper(t);
	const apps = await c.call("apps");
	assert.equal(apps, 'Running apps:\n- TextEdit: windows 1 "Untitled", 2 "Letter.rtf"\n- Notes: window 1 "Notes"\n- Terminal (Maestro runs in it): window 1 "maestro"\n\nScreens: 1 (2560 by 1440, main), 2 (1920 by 1080)');

	const snap = await c.call("app_snapshot", { app: "textedit" });
	assert.ok(snap.startsWith('TextEdit, window 1 "Untitled". Other windows: 2 "Letter.rtf".\nControls with [ref=...] can be used'), snap);
	assert.ok(snap.endsWith('- button "Bold" [ref=e3]\n- image "Seal" [ref=e9]\n- text area [ref=e2]: "Hello"'), snap);
	assert.match(await c.call("app_snapshot", { app: "TextEdit", window: "letter" }), /^TextEdit, window 2 "Letter\.rtf"\. Other windows: 1 "Untitled"\./);
	assert.match(await c.fails("app_snapshot", { app: "TextEdit", window: "invoice" }), /There is no window "invoice"/);

	assert.equal(await c.call("app_set_text", { app: "TextEdit", ref: "e2", text: "Dear Ada" }), 'The text area in TextEdit now holds "Dear Ada".');
	assert.match(await c.call("app_press", { app: "TextEdit", ref: "[ref=e3]" }), /^Pressed the button "Bold" in TextEdit\. Take a new app_snapshot/);
	assert.ok((await c.call("app_snapshot", { app: "TextEdit" })).endsWith('- text area [ref=e2]: "Dear Ada"'), "the result is read back");
	assert.deepEqual(c.did(), ['set e2 "Dear Ada"', "press e3"]);

	// A control with nothing to press by name is clicked in its middle, in the app, in front.
	assert.match(await c.call("app_press", { app: "TextEdit", ref: "e9" }), /^Clicked the image "Seal" in TextEdit\./);
	assert.deepEqual(c.lines().slice(-2), ["activate 100", "click 400,200 undefined xundefined"]);
	// A field that cannot be written into directly: clicked, everything selected, typed over.
	const typed = fakeHelper(t, {}, "typed-only");
	await typed.call("app_set_text", { app: "TextEdit", ref: "e2", text: "x" });
	assert.deepEqual(typed.did(), ["click 400,250 undefined xundefined", "key cmd+a to=100 front=100", 'type "x" to=100 front=100']);

	// A reference from before the window changed, or no reference at all.
	assert.match(await c.fails("app_press", { app: "TextEdit", ref: "e77" }), /That reference does not exist any more: the window has changed\. Take a new app_snapshot/);
	assert.match(await c.fails("app_press", { app: "TextEdit" }), /Say which control/);
	assert.match(await c.fails("app_snapshot", { app: "Pages" }), /Pages is not running\. Open it with app_open/);
	assert.match(await c.fails("app_snapshot", {}), /Say which app/);
	assert.match(await c.call("app_snapshot", { app: "Calculator" }).catch((e) => e.message), /Calculator is not running/);
	assert.match(await c.call("app_open", { app: "Calculator.app" }), /^Calculator was opened and is in front\. It has no window open\./);
	assert.match(await c.call("app_snapshot", { app: "Calculator" }), /^Calculator has no window open\..*app_menu/);
	assert.match(await c.call("app_open", { app: "notes" }), /^Notes was already running and is in front\. Window: 1 "Notes"\./);
	assert.match(await c.fails("app_open", { app: "Nope" }), /No app called "Nope" was found on this Mac/);
	assert.match(await c.fails("app_open", { app: "/tmp/evil.app" }), /Give the app's name, for example Safari, not a path/);
});

test("computer: menus are listed level by level and an entry is picked by its path", async (t) => {
	const c = fakeHelper(t);
	assert.equal(await c.call("app_menu", { app: "TextEdit" }), 'The menus of TextEdit:\n- File >\n- Format >\nGive path to look into one or to pick an entry. Example: path "File > Save".');
	assert.equal(await c.call("app_menu", { app: "TextEdit", path: "file" }), '"file" in TextEdit holds:\n- New   cmd+n\n- Save…   cmd+s\n- Open Recent >\n- Revert To (not available now)');
	assert.equal(await c.call("app_menu", { app: "TextEdit", path: "Format" }), '"Format" in TextEdit holds:\n- Wrap to Page (ticked)');
	assert.deepEqual(c.did(), [], "looking into menus presses nothing");
	assert.equal(await c.call("app_menu", { app: "TextEdit", path: "File > New" }), 'Picked "File > New" in TextEdit.');
	assert.match(await c.call("app_menu", { app: "TextEdit", path: "File > Save..." }), /^Picked "File > Save\.\.\." in TextEdit\. The app has not answered yet, which often means a dialog has opened\./);
	assert.deepEqual(c.did(), ["press m11", "press m12"]);
	assert.match(await c.fails("app_menu", { app: "TextEdit", path: "File > Export" }), /There is no "Export" in "File"\. There is:\n- New/);
	assert.match(await c.fails("app_menu", { app: "TextEdit", path: "Edit > Copy" }), /There is no "Edit" in the menu bar of TextEdit/);
	assert.match(await c.fails("app_menu", { app: "TextEdit", path: "File > New > Blank" }), /"File > New" is an entry, not a menu/);
	assert.match(await c.fails("app_menu", { app: "TextEdit", path: "File > Revert To" }), /is not available right now/);
	assert.deepEqual(c.did(), ["press m11", "press m12"]);
});

test("computer: by picture. A position in the picture the model was given is clicked at the right point of the screen", async (t) => {
	const c = fakeHelper(t, { imageSize: 1000 });
	// No picture yet: there is nothing a position could mean.
	assert.match(await c.fails("app_click", { app: "TextEdit", x: 10, y: 10 }), /you have not taken one yet\. Take one with app_screenshot first/);

	const shot = await c.call("app_screenshot", { app: "TextEdit" });
	assert.ok(shot.startsWith('Picture of TextEdit, window 1 "Untitled": 1280 by 800 pixels. For app_click, app_drag and app_scroll, x and y are pixels in this picture, counted from the top left corner (x from 0 to 1279, y from 0 to 799).'), shot);
	assert.ok(shot.endsWith(`[image/jpeg ${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString("base64")}]`), "the picture itself goes to the model");
	assert.deepEqual(fs.readdirSync(c.scratch), [], "and does not stay on the disk");
	assert.equal(c.lines().at(-1), "shot w1 edge=1000");

	// The window is 640 points wide at x = 100, the picture 1280 pixels: half a point per pixel.
	assert.match(await c.call("app_click", { app: "TextEdit", x: 640, y: 400 }), /^Clicked the button "Bold" at 640, 400 in TextEdit\./);
	assert.deepEqual(c.lines().slice(-2), ["activate 100 w1", "click 420.3,250.3 left x1"]);
	await c.call("app_click", { app: "TextEdit", x: 0, y: 0, count: 2 });
	assert.equal(c.lines().at(-1), "click 100.3,50.3 left x2");
	assert.match(await c.call("app_click", { app: "TextEdit", x: 1279, y: 799, button: "right" }), /^Right-clicked/);
	assert.equal(c.lines().at(-1), "click 739.8,449.8 right x1");
	await c.call("app_drag", { app: "TextEdit", x: 100, y: 100, to_x: 300, to_y: 500 });
	assert.equal(c.lines().at(-1), "drag 150.3,100.3 to 250.3,300.3");
	assert.match(await c.call("app_scroll", { app: "TextEdit", x: 640, y: 400, direction: "down" }), /^Scrolled down by 5 lines/);
	assert.equal(c.lines().at(-1), "scroll 420.3,250.3 dx=0 dy=-5");
	await c.call("app_scroll", { app: "TextEdit", x: 640, y: 400, direction: "left", amount: 2 });
	assert.equal(c.lines().at(-1), "scroll 420.3,250.3 dx=2 dy=0");

	// Outside the picture, or not numbers.
	assert.match(await c.fails("app_click", { app: "TextEdit", x: 1280, y: 10 }), /outside the last picture, which is 1280 by 800 pixels: x goes from 0 to 1279/);
	assert.match(await c.fails("app_click", { app: "TextEdit", x: "left", y: 10 }), /x and y must be numbers/);
	assert.match(await c.fails("app_scroll", { app: "TextEdit", x: 1, y: 1, direction: "sideways" }), /direction is up, down, left or right/);

	// The whole screen, and a second screen left of the main one.
	const screen = await c.call("app_screenshot");
	assert.match(screen, /^Picture of the whole screen 1 of 2: 1280 by 720 pixels\./);
	await c.call("app_click", { app: "TextEdit", x: 200, y: 100 });
	assert.equal(c.lines().at(-1), "click 401,201 left x1", "a pixel of this picture is two points of the screen");
	await c.call("app_screenshot", { screen: 2 });
	await c.call("app_click", { app: "TextEdit", x: 0, y: 0 });
	assert.equal(c.lines().at(-1), "click -1919.2,0.8 left x1");

	// A window that was moved after its picture was taken is clicked where it is now.
	const moved = fakeHelper(t, {}, "after-shot-moved");
	await moved.call("app_screenshot", { app: "TextEdit" });
	await moved.call("app_click", { app: "TextEdit", x: 640, y: 400 });
	assert.equal(moved.lines().at(-1), "click 920.3,350.3 left x1");

	// With a menu open the picture holds more than the window, and a window alone cannot be
	// photographed: the app comes to the front first, and positions count from where the picture starts.
	const menu = fakeHelper(t, {}, "menu-open");
	assert.match(await menu.call("app_screenshot", { app: "TextEdit" }), /^Picture of TextEdit, window 1 "Untitled", and what is open over it: 1360 by 1000 pixels\./);
	assert.deepEqual(menu.lines().slice(-3), ["shot w1 edge=1280", "activate 100 w1", "shot w1 edge=1280"]);
	await menu.call("app_click", { app: "TextEdit", x: 80, y: 0 });
	assert.equal(menu.lines().at(-1), "click 100.3,50.3 left x1", "40 points of menu lie left of the window");
	const both = fakeHelper(t, {}, "menu-open", "after-shot-moved");
	await both.call("app_screenshot", { app: "TextEdit" });
	await both.call("app_click", { app: "TextEdit", x: 80, y: 0 });
	assert.equal(both.lines().at(-1), "click 600.3,150.3 left x1");
	const closed = fakeHelper(t, {}, "closed");
	await closed.call("app_screenshot", { app: "TextEdit" });
	assert.match(await closed.fails("app_click", { app: "TextEdit", x: 640, y: 400 }), /The window in the last picture is gone\. Take a new app_screenshot/);
});

test("computer: an action lands in the app that was named, or not at all", async (t) => {
	const c = fakeHelper(t);
	// A reference of another app's control.
	assert.match(await c.fails("app_press", { app: "TextEdit", ref: "e20" }), /The reference e20 is not a control of TextEdit/);
	assert.match(await c.fails("app_set_text", { app: "Notes", ref: "e2", text: "x" }), /The reference e2 is not a control of Notes/);
	// A position in a picture of another app.
	await c.call("app_screenshot", { app: "TextEdit" });
	assert.match(await c.fails("app_click", { app: "Notes", x: 10, y: 10 }), /The last picture shows TextEdit, not Notes\. Take a picture of Notes first/);
	// A position on the whole screen where another app's window is.
	await c.call("app_screenshot");
	assert.match(await c.fails("app_click", { app: "TextEdit", x: 600, y: 100 }), /At that position is Notes, not TextEdit, so nothing was done\..*To act in Notes, name it as app/);
	assert.match(await c.fails("app_drag", { app: "TextEdit", x: 600, y: 100, to_x: 10, to_y: 10 }), /At that position is Notes, not TextEdit/);
	assert.match(await c.fails("app_scroll", { app: "TextEdit", x: 600, y: 100, direction: "down" }), /At that position is Notes/);
	assert.match(await c.call("app_click", { app: "Notes", x: 600, y: 100 }), /^Clicked the group at 600, 100 in Notes/);
	// Keys are sent to the app that was named and to no other, after it was brought to the front.
	await c.call("app_type", { app: "Notes", text: "Milk\nEggs" });
	await c.call("app_key", { app: "TextEdit", keys: "cmd+a delete" });
	assert.deepEqual(c.lines().slice(-5), ["activate 200", 'type "Milk\\nEggs" to=200 front=200', "activate 100", "key cmd+a to=100 front=100", "key delete to=100 front=100"]);
	assert.deepEqual(c.did().filter((l) => l.startsWith("click")), ["click 1201,201 left x1"], "nothing was clicked for any of the refusals");

	// An app that cannot be brought forward is not typed at.
	const stuck = fakeHelper(t, {}, "stuck");
	assert.match(await stuck.fails("app_type", { app: "TextEdit", text: "x" }), /TextEdit could not be brought to the front, so nothing was done in it/);
	assert.match(await stuck.fails("app_key", { app: "TextEdit", keys: "return" }), /could not be brought to the front/);
	assert.deepEqual(stuck.did(), []);
});

test("computer: Maestro does not click or type in the app it runs in, where its own questions are answered", async (t) => {
	const c = fakeHelper(t);
	// Looking is allowed.
	assert.match(await c.call("app_snapshot", { app: "Terminal" }), /- button "Allow" \[ref=e30\]/);
	assert.match(await c.call("app_screenshot", { app: "Terminal" }), /^Picture of Terminal/);
	assert.match(await c.call("app_menu", { app: "Terminal", path: "File" }), /holds:/);
	const refusal = /Terminal is the app Maestro itself runs in\. Maestro does not click, type or press there: that is where your owner answers Maestro's questions\. You can look at it \(app_snapshot, app_screenshot\)\. To run a command, use your own shell\./;
	for (const [name, args] of [
		["app_press", { ref: "e30" }],
		["app_set_text", { ref: "e30", text: "y" }],
		["app_type", { text: "y\n" }],
		["app_key", { keys: "return" }],
		["app_click", { x: 10, y: 10 }],
		["app_drag", { x: 10, y: 10, to_x: 20, to_y: 20 }],
		["app_scroll", { x: 10, y: 10, direction: "down" }],
		["app_menu", { path: "File > New" }],
	] as const) assert.match(await c.fails(name, { app: "terminal", ...args }), refusal, name);
	assert.deepEqual(c.did(), [], "nothing reached it");
	// Where Maestro does not run in an app with windows (a server, a service), there is no such app.
	const none = fakeHelper(t, {}, "no-host");
	assert.match(await none.call("app_type", { app: "Terminal", text: "ls" }), /^Typed 2 characters into Terminal/);
});

test("computer: Maestro does not click or type in the Maestro app either, also where the helper was started elsewhere", async (t) => {
		const c = fakeHelper(t, {}, "no-host", "maestro-app");
	assert.match(await c.call("apps"), /- Maestro \(the Maestro app\)/);
	assert.match(await c.call("app_snapshot", { app: "Maestro" }), /- button "Allow" \[ref=e30\]/);
	assert.match(await c.call("app_screenshot", { app: "Maestro" }), /^Picture of Maestro/);
	const refusal = /Maestro is the Maestro app\. Maestro does not click, type or press there: that is where your owner answers Maestro's questions\./;
	for (const [name, args] of [
		["app_press", { ref: "e30" }],
		["app_set_text", { ref: "e30", text: "y" }],
		["app_type", { text: "y\n" }],
		["app_key", { keys: "return" }],
		["app_click", { x: 10, y: 10 }],
		["app_drag", { x: 10, y: 10, to_x: 20, to_y: 20 }],
		["app_scroll", { x: 10, y: 10, direction: "down" }],
		["app_menu", { path: "File > New" }],
	] as const) assert.match(await c.fails(name, { app: "maestro", ...args }), refusal, name);
	assert.deepEqual(c.did(), [], "nothing reached it");
	// The packed app's id, and the copy a run from a checkout starts; nothing else.
	for (const bundle of ["com.maestro.desktop", "com.maestro.desktop.dev"]) assert.ok(answersHere({ host: false, bundle }), bundle);
	for (const bundle of ["com.maestro.desktopx", "com.github.Electron", ""]) assert.ok(!answersHere({ host: false, bundle }), bundle);
	// On Windows and Linux the helper names the program by its path: the app's, installed or an AppImage's.
	for (const bundle of ["C:\\Users\\me\\AppData\\Local\\Programs\\Maestro\\Maestro.exe", "/opt/Maestro/maestro"]) assert.ok(answersHere({ host: false, bundle }), bundle);
	for (const bundle of ["C:\\Windows\\notepad.exe", "/usr/bin/gedit", "/usr/bin/maestro-cli", "C:\\tools\\Nomaestro.exe"]) assert.ok(!answersHere({ host: false, bundle }), bundle);
});

test("computer: each call that touches an app or the screen asks the host first, as a look or an action", async (t) => {
	const c = fakeHelper(t);
	await c.call("apps");
	await c.call("app_snapshot", { app: "TextEdit" });
	await c.call("app_menu", { app: "TextEdit" });
	await c.call("app_menu", { app: "TextEdit", path: "File > New" });
	await c.call("app_screenshot", { screen: 2 });
	await c.call("app_key", { app: "TextEdit", keys: "return" });
	assert.deepEqual(c.authorized, ['{"app":"TextEdit","access":"read"}', '{"app":"TextEdit","access":"read"}', '{"app":"TextEdit","access":"read"}', '{"app":"TextEdit","access":"action"}', '{"screen":2,"access":"read"}', '{"app":"TextEdit","access":"action"}']);
	assert.deepEqual(fs.readdirSync(c.scratch), [], "no picture stays on the disk");
	assert.equal(appTarget("apps", {}), undefined);
	assert.equal(toolAccess("app_click", {}), "action");
});

test("computer: a missing grant is said in plain words, and an agent never makes macOS ask", async (t) => {
	const c = fakeHelper(t, {}, "no-access", "no-screen");
	const access = await c.fails("app_snapshot", { app: "TextEdit" });
	assert.equal(access, 'macOS does not let Maestro operate apps yet. Your owner has to allow it, once: open System Settings > Privacy & Security > Accessibility and switch on "Terminal", the app Maestro runs in. Nothing was done. Tell your owner this, and try again when they say it is done.');
	assert.match(await c.fails("app_screenshot"), /^macOS does not let Maestro take pictures of the screen yet\./);
	assert.deepEqual(c.lines().filter((l) => l.startsWith("status ask")), []);
	assert.deepEqual(c.did(), []);
	assert.match(grantText("accessibility", undefined, false), /switch on the app Maestro runs in/);
});

test("computer: the host's own codes: still being prepared, or ended", async () => {
	const slow = computer({ standIn: true }, { request: () => Promise.reject({ code: "building", error: "" }) });
	await assert.rejects(() => slow.call("apps", {}), (e: Error) => e.message === BUILDING);
	const ended = computer({ standIn: true }, { request: () => Promise.reject({ code: "ended", error: "Maestro's helper for app control stopped. Try once more." }) });
	await assert.rejects(() => ended.call("apps", {}), /helper for app control stopped/);
	await assert.rejects(() => ended.call("app_fly", {}), /The tool app_fly is not available/);
	const blind = computer({ standIn: true, images: false }, { request: async () => ({}) });
	await assert.rejects(() => blind.call("app_click", { app: "TextEdit", x: 1, y: 1 }), /The tool app_click is not available/);
});
