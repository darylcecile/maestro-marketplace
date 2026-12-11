// Designer provider: the reviewed no-import ESM bundle Maestro loads (io.github.darylcecile.maestro, API v3).
// Domain logic is shared by the agent tool and the host Designer specialist's RPC, and works with the Design view closed.
import { type DesignPreset, EMPTY_DESIGN, formatDesignNote, formatDesignPinsForPrompt, isDesignPreset } from "../core/design.ts";
import type { ExtensionHost, ExtensionPin, ExtensionRuntime, ExtensionUISpec } from "../host/extensions.ts";
import { base64ToBytes, bytesToBase64, encodeUtf8 } from "./bytes.ts";
import { contextToDesign, designOf, fromExtensionPin, setDesign } from "./state.ts";
import {
	bundleWorkspaceFrame,
	createDesignFrame,
	createDesignWorkspace,
	deleteDesignFrame,
	deleteDesignWorkspace,
	duplicateDesignFrame,
	exportWorkspaceFrame,
	exportWorkspaceFrameFile,
	importDesignFile,
	importDesignFolder,
	isDesignExportFormat,
	listDesignWorkspaces,
	readDesignWorkspace,
	readWorkspaceAsset,
	renameDesignFrame,
	renameDesignWorkspace,
	resolveWorkspaceDir,
	updateWorkspaceLayout,
	workerPath,
	writeDesignFrame,
} from "./store.ts";
import { DESIGN_TOOL_DESCRIPTION, DESIGN_TOOL_PARAMETERS, type DesignToolInput, runDesignTool } from "./tool.ts";

export const instructions = `Designer gives this task a Design canvas (a port of Pine Design). Designs live in the task's designs folder; call the design tool with action "list" for its exact path. Each workspace is a folder of HTML artboards and reference images with a workspace.json layout. Write self-contained HTML/CSS (local relative assets only; remote scripts are blocked), declare size with <meta name="pine-artboard" content="WxH" data-label="Name">, keep theme values in :root CSS variables, then call design "open". Read the owner's selection and pinned notes with design "status", apply them in source, and call "clear_pins" afterwards.`;

type Host = ExtensionHost;
const str = (v: unknown, what: string): string => {
	if (typeof v !== "string" || !v) throw new Error(`${what} is required`);
	return v;
};
const preset = (v: unknown): DesignPreset | undefined => (isDesignPreset(v) ? v : undefined);
const changed = (host: Host, what: string, workspace?: string) => host.emit("design.workspace", { what, workspace });

async function requireWorkspace(host: Host, slug: string) {
	const ws = await readDesignWorkspace(host.files, slug);
	if (!ws) throw new Error(`design workspace "${slug}" not found`);
	return ws;
}

/** Maestro renders the whole Design workspace with its host Designer specialist, which calls the RPC methods below. */
const DESIGN_SURFACE: ExtensionUISpec = { version: 1, root: "designer", elements: { designer: { type: "Designer", props: { protocol: 1 } } } };

export const runtime: ExtensionRuntime = {
	ui: { render: () => DESIGN_SURFACE },
	rpc: {
		"design.get": (_p, host: Host) => designOf(host),
		"design.set": (p, host: Host) => setDesign(host, p, "owner"),
		workspaces: async (_p, host: Host) => ({ root: workerPath(host.files), workspaces: await listDesignWorkspaces(host.files) }),
		workspace: async (p: { name: string }, host: Host) => ({ workspace: await requireWorkspace(host, str(p?.name, "workspace")) }),
		"workspace.create": async (p: { name?: string; slug?: string; preset?: string; blank?: boolean }, host: Host) => {
			const workspace = await createDesignWorkspace(host.files, { name: p?.name, slug: p?.slug, preset: preset(p?.preset), blank: p?.blank });
			changed(host, "create", workspace.slug);
			return { workspace };
		},
		"workspace.rename": async (p: { workspace: string; name: string }, host: Host) => {
			const workspace = await renameDesignWorkspace(host.files, str(p?.workspace, "workspace"), str(p?.name, "name"));
			changed(host, "rename", workspace.slug);
			return { workspace };
		},
		"workspace.delete": async (p: { workspace: string }, host: Host) => {
			await deleteDesignWorkspace(host.files, str(p?.workspace, "workspace"));
			changed(host, "delete", p.workspace);
			return { ok: true };
		},
		"workspace.layout": async (p: { workspace: string; frames: unknown }, host: Host) => ({ workspace: await updateWorkspaceLayout(host.files, str(p?.workspace, "workspace"), p?.frames) }),
		"frame.create": async (p: { workspace: string; title?: string; preset?: string; file?: string }, host: Host) => {
			const out = await createDesignFrame(host.files, str(p?.workspace, "workspace"), { title: p.title, preset: preset(p.preset), file: p.file });
			changed(host, "frame", out.workspace.slug);
			return out;
		},
		"frame.write": async (p: { workspace: string; file: string; text: string; expected?: string }, host: Host) => {
			if (typeof p?.text !== "string") throw new Error("text is required");
			return writeDesignFrame(host.files, str(p.workspace, "workspace"), str(p.file, "file"), p.text, typeof p.expected === "string" ? p.expected : undefined);
		},
		"frame.duplicate": async (p: { workspace: string; file: string }, host: Host) => duplicateDesignFrame(host.files, str(p?.workspace, "workspace"), str(p?.file, "file")),
		"frame.rename": async (p: { workspace: string; file: string; to: string }, host: Host) => renameDesignFrame(host.files, str(p?.workspace, "workspace"), str(p?.file, "file"), str(p?.to, "to")),
		"frame.delete": async (p: { workspace: string; file: string }, host: Host) => ({ workspace: await deleteDesignFrame(host.files, str(p?.workspace, "workspace"), str(p?.file, "file")) }),
		importFile: async (p: { workspace?: string; name: string; data: string; encoding: "utf8" | "base64"; width?: number; height?: number }, host: Host) => {
			const bytes = p?.encoding === "base64" ? base64ToBytes(str(p.data, "data")) : encodeUtf8(typeof p?.data === "string" ? p.data : "");
			const out = await importDesignFile(host.files, { workspace: p.workspace, name: str(p.name, "name"), bytes, width: p.width, height: p.height });
			changed(host, "import", out.workspace.slug);
			return out;
		},
		importFolder: async (p: { token: string; name?: string }, host: Host) => {
			const workspace = await importDesignFolder(host, str(p?.token, "folder"), p?.name);
			changed(host, "import", workspace.slug);
			return { workspace };
		},
		bundle: async (p: { workspace: string; file: string; etag?: string }, host: Host) => {
			const b = await bundleWorkspaceFrame(host.files, str(p?.workspace, "workspace"), str(p?.file, "file"));
			if (!b) throw new Error(`HTML design file not found: ${p.file}`);
			return p.etag && b.etag === p.etag ? { unchanged: true, etag: b.etag } : b;
		},
		asset: async (p: { workspace: string; file: string }, host: Host) => {
			const a = await readWorkspaceAsset(host.files, str(p?.workspace, "workspace"), str(p?.file, "file"));
			if (!a) throw new Error(`image not found: ${p.file}`);
			return a;
		},
		exportHtml: async (p: { workspace: string; file: string }, host: Host) => {
			const out = await exportWorkspaceFrame(host.files, str(p?.workspace, "workspace"), str(p?.file, "file"));
			if (!out) throw new Error(`HTML design file not found: ${p.file}`);
			return out;
		},
		exportFile: async (p: { workspace: string; file: string; format: string; width?: number; height?: number; scale?: number }, host: Host) => {
			if (!isDesignExportFormat(p?.format)) throw new Error('format must be "pdf" or "png"');
			const out = await exportWorkspaceFrameFile(host, str(p.workspace, "workspace"), str(p.file, "file"), p.format, p);
			if (!out) throw new Error(`HTML design file not found: ${p.file}`);
			return { mime: out.mime, name: out.name, base64: bytesToBase64(out.bytes) };
		},
	},
	async contextNote(host) {
		const state = await designOf(host);
		const dir = state.workspace ? await resolveWorkspaceDir(host.files, state.workspace) : undefined;
		return formatDesignNote(state, dir ? workerPath(host.files, dir) : undefined) ?? null;
	},
	async formatPins(pins: ExtensionPin[], host) {
		const ctx = await host.context.get();
		const design = pins.map(fromExtensionPin).filter((p) => p !== undefined);
		return formatDesignPinsForPrompt(design, design.length ? undefined : contextToDesign(ctx).selection);
	},
};

export const tools = [
	{
		name: "design",
		description: DESIGN_TOOL_DESCRIPTION,
		// Registered for read-only (review) workers too: list/status/export are read-safe, and the mutating actions
		// are refused by the live `canWrite` gate before any effect.
		permission: "read" as const,
		readOnly: true,
		parameters: DESIGN_TOOL_PARAMETERS,
		execute: async (input: DesignToolInput, host: { extension: ExtensionHost }) => runDesignTool(host.extension, input),
	},
];

export { EMPTY_DESIGN };
