// Ported from pmndre/pine @ 097a20a7fb20d004dc1c6c761caf700fa3ecec3f: src/tools.ts (`design` tool, lines 1272–1398)
// Copyright (c) 2026 Paul Henschel. MIT License; full notice in LICENSE-PINE at the package root.
// Maestro changes: TypeBox schema written as JSON Schema; per-agent designs dir replaced by the task's extension
// files (reported at their worker path); manager.designOf/setDesign replaced by domain/state.ts.
import { cleanDesignFile, type DesignPreset, DESIGN_PRESETS, formatDesignStatus, isDesignPreset, slugifyWorkspaceName } from "../core/design.ts";
import type { ExtensionHost } from "../host/extensions.ts";
import { designOf, setDesign } from "./state.ts";
import {
	ensureDesignWorkspace,
	exportWorkspaceFrameFile,
	isDesignExportFormat,
	listDesignWorkspaces,
	readDesignWorkspace,
	resolveWorkspaceDir,
	saveWorkspaceExport,
	syncWorkspaceFrames,
	workerPath,
} from "./store.ts";

export const DESIGN_TOOL_DESCRIPTION =
	'Open, inspect, or export artboards in the interactive Design pane (the task\'s designs folder, /<workspace>/ inside it). Each workspace is a folder containing HTML artboards and/or reference image frames displayed side-by-side on one infinite canvas. Write HTML/CSS files (using :root CSS variables for theme tokens and optional <meta name="pine-artboard" content="WxH" data-label="Name">) or images into a workspace folder, then call design with action "open" (passing workspace and optional file/files) to show them side by side. Call action "list" to see existing workspaces and your exact designs directory path. Call action "status" to read the open workspace, frames, currently selected element (selector, lines, HTML, styles), and pinned annotations. Call action "export" (with format "pdf" or "png" and optional workspace/file/scale) to render an HTML artboard offline into exports/<name>.pdf or exports/<name>.png inside the workspace. Call action "clear_pins" after applying annotations. A read-only worker can use "list", "status" and "export" (the export is then saved as a task artifact); "open", "clear_pins" and "close" need write access.';

export const DESIGN_TOOL_PARAMETERS = {
	type: "object",
	additionalProperties: false,
	required: ["action"],
	properties: {
		action: { type: "string", enum: ["open", "status", "list", "export", "clear_pins", "close"], description: '"open", "status", "list", "export", "clear_pins", or "close"' },
		workspace: { type: "string", description: 'Workspace slug or name inside your designs folder (for "open" or "export"), e.g. "gnosis-flyer". Omit to use the currently open workspace.' },
		file: { type: "string", description: 'Relative path of an HTML or image frame inside the workspace to focus/add/export, e.g. "index.html", "landscape.html", or "mood-1.png"' },
		files: { type: "array", items: { type: "string" }, description: 'Relative paths of multiple HTML or image frames inside the workspace to register and display side by side (for "open")' },
		preset: { type: "string", enum: DESIGN_PRESETS.map((p) => p.id), description: "Viewport or print format preset for the focused frame" },
		format: { type: "string", enum: ["pdf", "png"], description: 'Output format for "export": "pdf" or "png"' },
		scale: { type: "number", minimum: 1, maximum: 4, description: 'Pixel scale factor for PNG "export" (1–4, default 2)' },
		ids: { type: "array", items: { type: "string" }, description: 'Pin IDs to clear (for "clear_pins"); leave out to clear all pins' },
	},
} as const;

export interface DesignToolInput {
	action: "open" | "status" | "list" | "export" | "clear_pins" | "close";
	workspace?: string;
	file?: string;
	files?: string[];
	preset?: string;
	format?: string;
	scale?: number;
	ids?: string[];
}

const posixBase = (p: string) => p.slice(p.lastIndexOf("/") + 1);

async function listAction(host: ExtensionHost): Promise<string> {
	const root = workerPath(host.files);
	const workspaces = await listDesignWorkspaces(host.files);
	if (!workspaces.length) {
		return `No design workspaces yet.\nDesigns folder: ${root}\nCreate a workspace by calling design with action "open" and a workspace name (e.g. "my-flyer"), or write HTML/image files into ${workerPath(host.files, "<workspace-slug>")} and call design with action "open".`;
	}
	const lines = [`Designs folder: ${root}`, "", "Workspaces:"];
	for (const ws of workspaces) {
		const frames = ws.frames.length ? ws.frames.map((f) => `${f.file} (${f.kind}, ${f.width}×${f.height})`).join(", ") : "no frames yet";
		lines.push(`- ${ws.slug} ("${ws.name}") — ${workerPath(host.files, ws.slug)} — ${frames}`);
	}
	return lines.join("\n");
}

async function exportAction(host: ExtensionHost, p: DesignToolInput): Promise<string> {
	if (!isDesignExportFormat(p.format)) throw new Error('format must be "pdf" or "png"');
	const cur = await designOf(host);
	const wsSlug = typeof p.workspace === "string" && p.workspace.trim() ? p.workspace.trim() : cur.workspace;
	if (!wsSlug) throw new Error("workspace is required when no design workspace is open");
	const ws = await readDesignWorkspace(host.files, wsSlug);
	if (!ws) throw new Error(`no such design workspace: ${wsSlug}`);
	const targetFile = p.file ? cleanDesignFile(p.file) : cur.workspace === ws.slug && cur.activeFile ? cur.activeFile : ws.frames.find((f) => f.kind === "html")?.file;
	if (!targetFile) throw new Error(`no HTML frame found in workspace "${ws.slug}"`);
	const rendered = await exportWorkspaceFrameFile(host, ws.slug, targetFile, p.format, { scale: typeof p.scale === "number" ? p.scale : undefined });
	if (!rendered) throw new Error(`HTML design file not found: ${targetFile}`);
	if (!host.canWrite) {
		// Read-only workers keep the output as a task artifact instead of writing into the workspace.
		const artifact = await host.artifacts.save({ name: rendered.name, bytes: rendered.bytes });
		return `Exported ${targetFile} as ${p.format.toUpperCase()} (${rendered.bytes.length} bytes) to ${artifact.path} (shell: ${artifact.workerPath})`;
	}
	const saved = await saveWorkspaceExport(host.files, ws.slug, targetFile, p.format, rendered.bytes);
	return `Exported ${targetFile} as ${p.format.toUpperCase()} (${rendered.bytes.length} bytes) to ${workerPath(host.files, saved.relativePath)}`;
}

async function clearPinsAction(host: ExtensionHost, ids?: string[]): Promise<string> {
	const cur = await designOf(host);
	const wanted = Array.isArray(ids) && ids.length ? new Set(ids) : undefined;
	const nextPins = wanted ? cur.pins.filter((pin) => !wanted.has(pin.id)) : [];
	const cleared = cur.pins.length - nextPins.length;
	await setDesign(host, { pins: nextPins }, "agent");
	return cleared ? `Cleared ${cleared} pinned annotation${cleared === 1 ? "" : "s"}.` : "No matching pins to clear.";
}

function wantedFilesOf(p: DesignToolInput): { wanted: string[]; active?: string } {
	const wanted: string[] = [];
	for (const f of Array.isArray(p.files) ? p.files : []) {
		const clean = cleanDesignFile(f);
		if (!clean) throw new Error(`invalid design frame path: ${f}`);
		wanted.push(clean);
	}
	const active = p.file ? cleanDesignFile(p.file) : undefined;
	if (p.file && !active) throw new Error(`invalid design frame path: ${p.file}`);
	if (active && !wanted.includes(active)) wanted.unshift(active);
	return { wanted, active };
}

async function resolveOpenWorkspace(host: ExtensionHost, p: DesignToolInput, wanted: string[], active?: string): Promise<{ name: string; active?: string }> {
	const named = typeof p.workspace === "string" && p.workspace.trim() ? p.workspace.trim() : undefined;
	if (named) return { name: named, active };
	const cur = await designOf(host);
	if (cur.workspace && (await readDesignWorkspace(host.files, cur.workspace))) return { name: cur.workspace, active };
	if (wanted.length) {
		const first = wanted[0];
		const slash = first.indexOf("/");
		if (slash > 0 && (await readDesignWorkspace(host.files, first.slice(0, slash)))) {
			const ws = first.slice(0, slash);
			for (let i = 0; i < wanted.length; i++) if (wanted[i].startsWith(`${ws}/`)) wanted[i] = wanted[i].slice(ws.length + 1);
			return { name: ws, active: active?.startsWith(`${ws}/`) ? active.slice(ws.length + 1) : active };
		}
		return { name: slugifyWorkspaceName(posixBase(first)), active };
	}
	const existing = await listDesignWorkspaces(host.files);
	return { name: existing[0]?.slug ?? "design", active };
}

async function openAction(host: ExtensionHost, p: DesignToolInput): Promise<string> {
	const { wanted, active: rawActive } = wantedFilesOf(p);
	const { name, active } = await resolveOpenWorkspace(host, p, wanted, rawActive);
	const preset = p.preset && isDesignPreset(p.preset) ? (p.preset as DesignPreset) : undefined;
	const ensured = await ensureDesignWorkspace(host.files, name);
	const synced = wanted.length ? await syncWorkspaceFrames(host.files, ensured.slug, wanted, preset) : ((await readDesignWorkspace(host.files, ensured.slug)) ?? ensured);
	const wsDir = workerPath(host.files, synced.slug);
	const allFrameFiles = synced.frames.map((f) => f.file);
	const activeFile = (active && allFrameFiles.includes(active) ? active : undefined) ?? active ?? allFrameFiles[0];
	const missing: string[] = [];
	for (const f of wanted) if (!(await host.files.stat(`${synced.slug}/${f}`).catch(() => null))) missing.push(f);
	const next = await setDesign(
		host,
		{ open: true, workspace: synced.slug, files: allFrameFiles.length ? allFrameFiles : wanted, ...(activeFile ? { activeFile } : { activeFile: null }), ...(preset ? { preset } : {}) },
		"agent",
	);
	const framesDesc = synced.frames.length
		? `Frames on canvas (${synced.frames.length}): ${synced.frames.map((f) => `${f.file} [${f.kind} ${f.width}×${f.height}]`).join(", ")}.`
		: `Workspace folder is empty — write HTML or image files into ${wsDir} and call design open again.`;
	const warn = missing.length ? `\nNote: not found on disk yet in ${wsDir}: ${missing.join(", ")}` : "";
	return `Opened Design workspace "${synced.name}" (${synced.slug}) at ${wsDir}${next.activeFile ? `, focused on ${next.activeFile}` : ""}.\n${framesDesc}${warn}`;
}

const MUTATING = new Set<DesignToolInput["action"]>(["open", "clear_pins", "close"]);

/** Executes the agent `design` tool. Works whether or not the Design view is mounted. */
export async function runDesignTool(host: ExtensionHost, p: DesignToolInput): Promise<string> {
	if (MUTATING.has(p.action) && !host.canWrite) {
		throw new Error(`design "${p.action}" changes the task's designs, and this worker is read-only here. Use "list", "status" or "export" instead.`);
	}
	switch (p.action) {
		case "list":
			return listAction(host);
		case "status": {
			const cur = await designOf(host);
			const dir = cur.workspace ? await resolveWorkspaceDir(host.files, cur.workspace) : undefined;
			return formatDesignStatus(cur, dir ? workerPath(host.files, dir) : undefined);
		}
		case "close":
			await setDesign(host, { open: false }, "agent");
			return "Design pane closed.";
		case "clear_pins":
			return clearPinsAction(host, p.ids);
		case "export":
			return exportAction(host, p);
		case "open":
			return openAction(host, p);
		default:
			throw new Error(`unknown design action: ${String((p as { action?: unknown }).action)}`);
	}
}
