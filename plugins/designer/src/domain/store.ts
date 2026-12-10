// Ported from pmndre/pine @ 097a20a7fb20d004dc1c6c761caf700fa3ecec3f: src/design-store.ts, src/workspace-view.ts (design bundling/export), src/design-export.ts (naming/limits)
// Copyright (c) 2026 Paul Henschel. MIT License; full notice in LICENSE-PINE at the package root.
// Maestro changes: node:fs/sandbox helpers replaced by the host's scoped ExtensionFiles (which rejects traversal and
// symlinks and writes atomically); Buffer replaced by Uint8Array; frame writes check an expected preimage so a visual
// edit never overwrites an agent's newer write; folder import reads owner-dialog tokens; render goes through host.render;
// no automatic pruning.
import {
	blankDesignHtml,
	cleanDesignFile,
	cleanWorkspaceSlug,
	collectRelativeAssets,
	DESIGN_PRESETS,
	type DesignFrameLayout,
	type DesignPreset,
	type DesignWorkspaceInfo,
	type DesignWorkspaceManifest,
	designFrameKind,
	extractArtboardMeta,
	extractCssUrls,
	isDesignHtmlFile,
	isDesignImageFile,
	nextFramePosition,
	resolveRelativeAsset,
	rewriteCssUrls,
	sanitizeFrameLayout,
	sanitizeWorkspaceManifest,
	slugifyWorkspaceName,
} from "../core/design.ts";
import type { ExtensionFiles, ExtensionHost } from "../host/extensions.ts";
import { base64ToBytes, bytesToBase64, decodeUtf8, encodeUtf8 } from "./bytes.ts";

export const MANIFEST_FILE = "workspace.json";
export const MAX_EDIT = 32 * 1024 * 1024;
export const MAX_IMPORT_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_IMPORT_FOLDER_FILES = 500;
export const MAX_IMPORT_FOLDER_BYTES = 100 * 1024 * 1024;
const MAX_EXPORT_BYTES = 50 * 1024 * 1024;
const SKIP_FOLDER_ENTRIES = new Set([".git", "node_modules", ".DS_Store", "Thumbs.db", ".pine", ".maestro"]);

const ASSET_MIME: Record<string, string> = {
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".webp": "image/webp",
	".gif": "image/gif",
	".svg": "image/svg+xml",
	".avif": "image/avif",
	".bmp": "image/bmp",
	".ico": "image/x-icon",
};

const DESIGN_MIME: Record<string, string> = {
	".css": "text/css; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".mjs": "text/javascript; charset=utf-8",
	".svg": "image/svg+xml",
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".gif": "image/gif",
	".webp": "image/webp",
	".avif": "image/avif",
	".ico": "image/x-icon",
	".woff": "font/woff",
	".woff2": "font/woff2",
	".ttf": "font/ttf",
	".otf": "font/otf",
	".json": "application/json",
};

export type DesignExportFormat = "pdf" | "png";
export const isDesignExportFormat = (v: unknown): v is DesignExportFormat => v === "pdf" || v === "png";

export interface DesignBundle {
	file: string;
	html: string;
	assets: Record<string, { mime: string; data: string }>;
	truncated?: boolean;
	etag?: string;
}

/** Thrown when a frame changed on disk since the editor read it. */
export class DesignConflictError extends Error {
	constructor(file: string) {
		super(`${file} changed on disk since it was opened (probably by the agent). Reloaded the latest version; apply the edit again.`);
		this.name = "DesignConflictError";
	}
}

// ---- small path helpers (POSIX, relative to host.files.root) ----

const join = (...parts: string[]) => parts.filter((p) => p && p !== ".").join("/");
const basename = (p: string) => p.slice(p.lastIndexOf("/") + 1);
const dirname = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : ".");
const extname = (p: string) => {
	const b = basename(p);
	const i = b.lastIndexOf(".");
	return i > 0 ? b.slice(i) : "";
};
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

async function exists(files: ExtensionFiles, rel: string): Promise<boolean> {
	return (await files.stat(rel).catch(() => null)) !== null;
}

async function isFile(files: ExtensionFiles, rel: string): Promise<{ size: number; mtimeMs: number } | undefined> {
	const st = await files.stat(rel).catch(() => null);
	return st?.kind === "file" ? st : undefined;
}

async function readBounded(files: ExtensionFiles, rel: string, max: number): Promise<Uint8Array> {
	const st = await isFile(files, rel);
	if (!st) throw new Error(`${rel} is not a regular file`);
	if (st.size > max) throw new Error(`file exceeds maximum size (${max} bytes)`);
	return files.read(rel);
}

async function readHeadUtf8(files: ExtensionFiles, rel: string, max: number): Promise<string> {
	const bytes = await files.read(rel);
	return decodeUtf8(bytes.subarray(0, Math.min(bytes.length, max)));
}

/** Reads intrinsic pixel dimensions from PNG, GIF, JPEG, WebP, or SVG bytes without external deps. */
export function readImageDimensions(bytes: Uint8Array, ext: string): { width: number; height: number } | undefined {
	const lower = ext.toLowerCase();
	const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const ascii = (s: number, e: number) => String.fromCharCode(...bytes.subarray(s, e));
	const ok = (width: number, height: number) => (width > 0 && height > 0 ? { width, height } : undefined);
	if (lower === ".png" && bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
		const r = ok(dv.getUint32(16), dv.getUint32(20));
		if (r) return r;
	}
	if (lower === ".gif" && bytes.length >= 10 && ascii(0, 3) === "GIF") {
		const r = ok(dv.getUint16(6, true), dv.getUint16(8, true));
		if (r) return r;
	}
	if ((lower === ".jpg" || lower === ".jpeg") && bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
		let off = 2;
		while (off + 9 < bytes.length) {
			if (bytes[off] !== 0xff) {
				off++;
				continue;
			}
			const marker = bytes[off + 1];
			if (marker === 0xd9 || marker === 0xda) break;
			const len = dv.getUint16(off + 2);
			if (len < 2) break;
			if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)) {
				const r = ok(dv.getUint16(off + 7), dv.getUint16(off + 5));
				if (r) return r;
			}
			off += 2 + len;
		}
	}
	if (lower === ".webp" && bytes.length >= 30 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") {
		const chunk = ascii(12, 16);
		const u24 = (o: number) => bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16);
		if (chunk === "VP8X") {
			const r = ok(1 + u24(24), 1 + u24(27));
			if (r) return r;
		} else if (chunk === "VP8 ") {
			const r = ok(dv.getUint16(26, true) & 0x3fff, dv.getUint16(28, true) & 0x3fff);
			if (r) return r;
		} else if (chunk === "VP8L" && bytes.length >= 25) {
			const [b0, b1, b2, b3] = [bytes[21], bytes[22], bytes[23], bytes[24]];
			const r = ok(1 + (((b1 & 0x3f) << 8) | b0), 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)));
			if (r) return r;
		}
	}
	if (lower === ".svg") {
		const head = decodeUtf8(bytes.subarray(0, Math.min(bytes.length, 4096)));
		const vb = /viewBox\s*=\s*["']\s*[\d.-]+\s+[\d.-]+\s+([\d.]+)\s+([\d.]+)\s*["']/i.exec(head);
		if (vb) {
			const r = ok(Math.round(Number(vb[1])), Math.round(Number(vb[2])));
			if (r) return r;
		}
		const w = /\bwidth\s*=\s*["']([\d.]+)(?:px)?["']/i.exec(head);
		const h = /\bheight\s*=\s*["']([\d.]+)(?:px)?["']/i.exec(head);
		if (w && h) return ok(Math.round(Number(w[1])), Math.round(Number(h[1])));
	}
	return undefined;
}

/** Scales natural image dimensions down to a comfortable canvas frame size while preserving aspect ratio. */
function canvasImageSize(natural?: { width: number; height: number }): { width: number; height: number } {
	if (!natural || natural.width <= 0 || natural.height <= 0) return { width: 560, height: 420 };
	const scale = Math.min(1, 760 / Math.max(natural.width, natural.height));
	return { width: Math.max(120, Math.round(natural.width * scale)), height: Math.max(120, Math.round(natural.height * scale)) };
}

const presetInfo = (preset?: DesignPreset) => (preset ? DESIGN_PRESETS.find((p) => p.id === preset) : undefined);

async function defaultFrameDimensions(
	files: ExtensionFiles,
	wsDir: string,
	file: string,
	preset?: DesignPreset,
): Promise<{ width: number; height: number; label?: string; preset?: DesignPreset }> {
	const full = join(wsDir, file);
	if (isDesignHtmlFile(file)) {
		try {
			const meta = extractArtboardMeta(await readHeadUtf8(files, full, 64 * 1024));
			if (meta.width && meta.height) {
				const matched = DESIGN_PRESETS.find((p) => p.width === meta.width && p.height === meta.height)?.id;
				return { width: meta.width, height: meta.height, label: meta.label, preset: matched ?? preset };
			}
			const info = presetInfo(preset);
			if (info?.width && info?.height) return { width: info.width, height: info.height, label: meta.label, preset };
			return { width: 1280, height: 900, label: meta.label };
		} catch {
			const info = presetInfo(preset);
			return { width: info?.width ?? 1280, height: info?.height ?? 900, preset };
		}
	}
	try {
		const bytes = await files.read(full);
		return canvasImageSize(readImageDimensions(bytes.subarray(0, 65536), extname(file)));
	} catch {
		return { width: 560, height: 420 };
	}
}

function humanizeSlug(slug: string): string {
	return slug.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim() || slug;
}

/** Resolves a workspace directory (relative to the designs root), verifying it is a directory. */
export async function resolveWorkspaceDir(files: ExtensionFiles, slug: string): Promise<string | undefined> {
	const clean = cleanWorkspaceSlug(slug);
	if (!clean) return undefined;
	const st = await files.stat(clean).catch(() => null);
	return st?.kind === "directory" ? clean : undefined;
}

const under = (root: string, rel?: string) => (rel ? `${root.replace(/\/$/, "")}/${rel}` : root);

/** Agent-facing location: the path file tools use, plus the same folder's path inside the worker shell. */
export const workerPath = (files: ExtensionFiles, rel?: string) => {
	const file = under(files.root, rel);
	const shell = under(files.workerRoot, rel);
	return file === shell ? file : `${file} (shell: ${shell})`;
};

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
	if (a.length !== b.length) return false;
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
	return true;
}

/** Reads a workspace manifest and reconciles it with top-level HTML & image files on disk. */
export async function readDesignWorkspace(files: ExtensionFiles, slug: string): Promise<DesignWorkspaceInfo | undefined> {
	const dir = await resolveWorkspaceDir(files, slug);
	if (!dir) return undefined;

	let rawManifest: unknown;
	try {
		if (await isFile(files, join(dir, MANIFEST_FILE))) rawManifest = JSON.parse(decodeUtf8(await readBounded(files, join(dir, MANIFEST_FILE), MAX_EDIT)));
	} catch {
		// No manifest yet or unreadable — build from files on disk.
	}

	const manifest = sanitizeWorkspaceManifest(rawManifest, humanizeSlug(dir));
	const kept: DesignFrameLayout[] = [];
	const frameMtimes: Record<string, number> = {};
	const seen = new Set<string>();
	let newestMtime = manifest.updatedAt;

	for (const frame of manifest.frames) {
		const st = await isFile(files, join(dir, frame.file));
		if (!st) continue;
		const mtime = Math.round(st.mtimeMs);
		if (mtime > newestMtime) newestMtime = mtime;
		seen.add(frame.file);
		frameMtimes[frame.file] = mtime;
		if (frame.kind === "html" && !frame.label) {
			try {
				const meta = extractArtboardMeta(await readHeadUtf8(files, join(dir, frame.file), 64 * 1024));
				if (meta.label) frame.label = meta.label;
			} catch {}
		}
		kept.push(frame);
	}

	// Auto-discover new top-level HTML files (e.g. written by the agent). Indexed (folder-imported) workspaces keep
	// `index.html` as their entry, and bare images only appear when explicitly added.
	if (!manifest.indexed) {
		const entries = (await files.list(dir).catch(() => [])).sort((a, b) => {
			if (a.name === "index.html") return -1;
			if (b.name === "index.html") return 1;
			return a.name.localeCompare(b.name);
		});
		for (const entry of entries) {
			if (entry.name.startsWith(".") || entry.name === MANIFEST_FILE) continue;
			if (entry.mtimeMs > newestMtime) newestMtime = Math.round(entry.mtimeMs);
			if (entry.kind !== "file" || !isDesignHtmlFile(entry.name) || seen.has(entry.name)) continue;
			seen.add(entry.name);
			frameMtimes[entry.name] = Math.round(entry.mtimeMs);
			const pos = nextFramePosition(kept, 80);
			const dims = await defaultFrameDimensions(files, dir, entry.name);
			kept.push({
				file: entry.name,
				kind: "html",
				...(dims.label ? { label: dims.label } : {}),
				x: pos.x,
				y: pos.y,
				width: dims.width,
				height: dims.height,
				...(dims.preset ? { preset: dims.preset } : {}),
			});
		}
	}

	return {
		slug: dir,
		name: manifest.name,
		createdAt: manifest.createdAt,
		updatedAt: newestMtime,
		...(manifest.indexed ? { indexed: true } : {}),
		frames: kept,
		frameMtimes,
	};
}

/** Lists all design workspaces, newest first. */
export async function listDesignWorkspaces(files: ExtensionFiles): Promise<DesignWorkspaceInfo[]> {
	const entries = await files.list().catch(() => []);
	const out: DesignWorkspaceInfo[] = [];
	for (const e of entries) {
		if (e.name.startsWith(".") || e.kind !== "directory") continue;
		const info = await readDesignWorkspace(files, e.name);
		if (info) out.push(info);
	}
	return out.sort((a, b) => b.updatedAt - a.updatedAt || a.slug.localeCompare(b.slug));
}

async function uniqueSlug(files: ExtensionFiles, wanted: string): Promise<string> {
	const base = slugifyWorkspaceName(wanted);
	if (!(await exists(files, base))) return base;
	for (let i = 2; i < 1000; i++) {
		const cand = `${base}-${i}`;
		if (!(await exists(files, cand))) return cand;
	}
	return `${base}-${Date.now().toString(36)}`;
}

async function uniqueFileName(files: ExtensionFiles, wsDir: string, wanted: string): Promise<string> {
	const clean = basename(wanted).replace(/[/\\:\0]/g, "-").trim() || "frame.html";
	if (!(await exists(files, join(wsDir, clean)))) return clean;
	const ext = extname(clean);
	const stem = clean.slice(0, clean.length - ext.length) || "frame";
	for (let i = 2; i < 1000; i++) {
		const cand = `${stem}-${i}${ext}`;
		if (!(await exists(files, join(wsDir, cand)))) return cand;
	}
	return `${stem}-${Date.now().toString(36)}${ext}`;
}

const manifestOf = (cur: DesignWorkspaceInfo, frames: DesignFrameLayout[], name = cur.name): DesignWorkspaceManifest => ({
	name,
	createdAt: cur.createdAt,
	updatedAt: Date.now(),
	...(cur.indexed ? { indexed: true } : {}),
	frames,
});

async function writeManifest(files: ExtensionFiles, slug: string, manifest: DesignWorkspaceManifest): Promise<DesignWorkspaceInfo> {
	const dir = await resolveWorkspaceDir(files, slug);
	if (!dir) throw new Error(`design workspace "${slug}" not found`);
	const clean = sanitizeWorkspaceManifest({ ...manifest, updatedAt: Date.now() }, humanizeSlug(slug));
	await files.write(join(dir, MANIFEST_FILE), encodeUtf8(`${JSON.stringify(clean, null, 2)}\n`));
	return (await readDesignWorkspace(files, slug)) ?? { slug, ...clean };
}

async function requireWorkspace(files: ExtensionFiles, slug: string): Promise<DesignWorkspaceInfo> {
	const cur = await readDesignWorkspace(files, slug);
	if (!cur) throw new Error(`design workspace "${slug}" not found`);
	return cur;
}

const presetNoun = (preset: DesignPreset, flyer: string, slide: string, post: string, other: string) =>
	preset === "flyer-a4" || preset === "flyer-letter" ? flyer : preset === "slide" ? slide : preset === "square" || preset === "story" ? post : other;

/** Creates a new design workspace folder, optionally with a starter blank HTML frame. */
export async function createDesignWorkspace(
	files: ExtensionFiles,
	opts: { name?: string; slug?: string; preset?: DesignPreset; blank?: boolean } = {},
): Promise<DesignWorkspaceInfo> {
	const preset: DesignPreset = opts.preset && opts.preset !== "auto" ? opts.preset : "flyer-a4";
	const name = (opts.name ?? "").trim().slice(0, 120) || presetNoun(preset, "Untitled Flyer", "Untitled Slide", "Untitled Post", "Untitled Design");
	const cleanSlug = opts.slug ? cleanWorkspaceSlug(opts.slug) : undefined;
	const slug = cleanSlug && !(await exists(files, cleanSlug)) ? cleanSlug : await uniqueSlug(files, opts.slug || name);
	await files.mkdir(slug);

	const frames: DesignFrameLayout[] = [];
	if (opts.blank !== false) {
		await files.write(join(slug, "index.html"), encodeUtf8(blankDesignHtml(name, preset)));
		const info = presetInfo(preset);
		frames.push({ file: "index.html", kind: "html", label: name, x: 0, y: 0, width: info?.width ?? 1280, height: info?.height ?? 900, preset });
	}
	const now = Date.now();
	return writeManifest(files, slug, { name, createdAt: now, updatedAt: now, frames });
}

/** Opens an existing workspace for an agent tool call, or creates a fresh empty one. */
export async function ensureDesignWorkspace(files: ExtensionFiles, rawName: string): Promise<DesignWorkspaceInfo> {
	const existingSlug = cleanWorkspaceSlug(rawName);
	if (existingSlug) {
		const found = await readDesignWorkspace(files, existingSlug);
		if (found) return found;
	}
	const slug = slugifyWorkspaceName(rawName);
	const bySlug = await readDesignWorkspace(files, slug);
	if (bySlug) return bySlug;
	return createDesignWorkspace(files, { name: rawName.trim() || humanizeSlug(slug), slug, blank: false });
}

/** Ensures named HTML or image files inside a workspace are registered as positioned frames. */
export async function syncWorkspaceFrames(files: ExtensionFiles, slug: string, wanted: string[], preset?: DesignPreset): Promise<DesignWorkspaceInfo> {
	const cur = await requireWorkspace(files, slug);
	const frames = [...cur.frames];
	let changed = false;
	for (const raw of wanted) {
		const clean = cleanDesignFile(raw);
		const kind = clean ? designFrameKind(clean) : undefined;
		if (!clean || !kind || !(await isFile(files, join(cur.slug, clean)))) continue;
		const existing = frames.find((f) => f.file === clean);
		if (existing) {
			const info = preset && preset !== "auto" && kind === "html" ? presetInfo(preset) : undefined;
			if (info?.width && info?.height && (existing.width !== info.width || existing.height !== info.height)) {
				existing.width = info.width;
				existing.height = info.height;
				existing.preset = preset;
				changed = true;
			}
			continue;
		}
		const pos = nextFramePosition(frames, 80);
		const dims = await defaultFrameDimensions(files, cur.slug, clean, preset);
		frames.push({
			file: clean,
			kind,
			...(dims.label ? { label: dims.label } : {}),
			x: pos.x,
			y: pos.y,
			width: dims.width,
			height: dims.height,
			...(dims.preset ? { preset: dims.preset } : {}),
		});
		changed = true;
	}
	return changed ? writeManifest(files, cur.slug, manifestOf(cur, frames)) : cur;
}

export async function renameDesignWorkspace(files: ExtensionFiles, slug: string, name: string): Promise<DesignWorkspaceInfo> {
	const cur = await requireWorkspace(files, slug);
	const trimmed = name.trim().slice(0, 120);
	if (!trimmed) throw new Error("workspace name cannot be empty");
	return writeManifest(files, cur.slug, manifestOf(cur, cur.frames, trimmed));
}

/** Permanently removes a design workspace folder (owner action only). */
export async function deleteDesignWorkspace(files: ExtensionFiles, slug: string): Promise<void> {
	const dir = await resolveWorkspaceDir(files, slug);
	if (dir) await files.remove(dir, { recursive: true });
}

export async function updateWorkspaceLayout(files: ExtensionFiles, slug: string, rawFrames: unknown): Promise<DesignWorkspaceInfo> {
	const cur = await requireWorkspace(files, slug);
	if (!Array.isArray(rawFrames)) throw new Error("frames array required");
	const byFile = new Map(cur.frames.map((f) => [f.file, f]));
	const next: DesignFrameLayout[] = [];
	const seen = new Set<string>();
	for (const raw of rawFrames) {
		const clean = sanitizeFrameLayout(raw);
		const existing = clean && !seen.has(clean.file) ? byFile.get(clean.file) : undefined;
		if (!clean || !existing) continue;
		seen.add(clean.file);
		next.push({ ...existing, x: clean.x, y: clean.y, width: clean.width, height: clean.height, ...(clean.label ? { label: clean.label } : {}), ...(clean.preset ? { preset: clean.preset } : {}) });
	}
	for (const f of cur.frames) if (!seen.has(f.file)) next.push(f);
	return writeManifest(files, cur.slug, manifestOf(cur, next));
}

export async function createDesignFrame(
	files: ExtensionFiles,
	slug: string,
	opts: { title?: string; preset?: DesignPreset; file?: string } = {},
): Promise<{ workspace: DesignWorkspaceInfo; frame: DesignFrameLayout }> {
	const cur = await requireWorkspace(files, slug);
	const preset: DesignPreset = opts.preset && opts.preset !== "auto" ? opts.preset : "flyer-a4";
	const title = (opts.title ?? "").trim().slice(0, 120) || presetNoun(preset, "Untitled Flyer", "Untitled Slide", "Untitled Post", "Untitled Frame");
	const wanted = opts.file ? cleanDesignFile(opts.file) : undefined;
	const file =
		wanted && !wanted.includes("/") && isDesignHtmlFile(wanted) && !(await exists(files, join(cur.slug, wanted)))
			? wanted
			: await uniqueFileName(files, cur.slug, `${presetNoun(preset, "flyer", "slide", "post", "frame")}.html`);
	await files.write(join(cur.slug, file), encodeUtf8(blankDesignHtml(title, preset)), { expected: null });
	const pos = nextFramePosition(cur.frames, 80);
	const info = presetInfo(preset);
	const frame: DesignFrameLayout = { file, kind: "html", label: title, x: pos.x, y: pos.y, width: info?.width ?? 1280, height: info?.height ?? 900, preset };
	const workspace = await writeManifest(files, cur.slug, manifestOf(cur, [...cur.frames, frame]));
	return { workspace, frame };
}

/**
 * Writes edited HTML back to a frame. `expected` is the text the editor based the edit on; when the file on disk
 * differs (an agent wrote it meanwhile) the write is refused with DesignConflictError.
 */
export async function writeDesignFrame(files: ExtensionFiles, slug: string, file: string, text: string, expected?: string): Promise<{ size: number }> {
	const dir = await resolveWorkspaceDir(files, slug);
	if (!dir) throw new Error(`design workspace "${slug}" not found`);
	const clean = cleanDesignFile(file);
	if (!clean) throw new Error(`invalid design frame path: ${file}`);
	const bytes = encodeUtf8(text);
	if (bytes.length > MAX_EDIT) throw new Error(`file is too large to edit (${bytes.length} bytes, max ${MAX_EDIT})`);
	if (typeof expected !== "string") {
		await files.write(join(dir, clean), bytes);
		return { size: bytes.length };
	}
	const preimage = encodeUtf8(expected);
	try {
		await files.write(join(dir, clean), bytes, { expected: preimage });
	} catch (e) {
		const current = await files.read(join(dir, clean)).catch(() => null);
		if (!current || !sameBytes(current, preimage)) throw new DesignConflictError(clean);
		throw e;
	}
	return { size: bytes.length };
}

export async function duplicateDesignFrame(files: ExtensionFiles, slug: string, file: string): Promise<{ workspace: DesignWorkspaceInfo; frame: DesignFrameLayout }> {
	const cur = await requireWorkspace(files, slug);
	const clean = cleanDesignFile(file);
	if (!clean) throw new Error(`invalid frame path: ${file}`);
	if (!(await isFile(files, join(cur.slug, clean)))) throw new Error(`frame "${clean}" not found`);
	const bytes = await readBounded(files, join(cur.slug, clean), MAX_IMPORT_FILE_BYTES);
	const relDir = dirname(clean);
	const targetDir = relDir === "." ? cur.slug : join(cur.slug, relDir);
	const copyName = await uniqueFileName(files, targetDir, basename(clean));
	const copyRel = relDir === "." ? copyName : `${relDir}/${copyName}`;
	await files.write(join(targetDir, copyName), bytes, { expected: null });
	const existing = cur.frames.find((f) => f.file === clean);
	const pos = existing ? { x: Math.round(existing.x + existing.width + 80), y: existing.y } : nextFramePosition(cur.frames, 80);
	const dims = existing ? { width: existing.width, height: existing.height, preset: existing.preset } : await defaultFrameDimensions(files, cur.slug, copyRel);
	const frame: DesignFrameLayout = {
		file: copyRel,
		kind: existing?.kind ?? designFrameKind(copyRel) ?? "html",
		label: existing?.label ? `${existing.label} Copy` : undefined,
		x: pos.x,
		y: pos.y,
		width: dims.width,
		height: dims.height,
		...(dims.preset ? { preset: dims.preset } : {}),
	};
	const workspace = await writeManifest(files, cur.slug, manifestOf(cur, [...cur.frames, frame]));
	return { workspace, frame };
}

export async function renameDesignFrame(files: ExtensionFiles, slug: string, file: string, to: string): Promise<{ workspace: DesignWorkspaceInfo; file: string }> {
	const cur = await requireWorkspace(files, slug);
	const fromClean = cleanDesignFile(file);
	const toClean = cleanDesignFile(to);
	if (!fromClean || !toClean) throw new Error("invalid frame file name");
	if (fromClean === toClean) return { workspace: cur, file: toClean };
	if (!(await isFile(files, join(cur.slug, fromClean)))) throw new Error(`frame "${fromClean}" not found`);
	if (await exists(files, join(cur.slug, toClean))) throw new Error(`"${toClean}" already exists in this workspace`);
	if (dirname(toClean) !== ".") await files.mkdir(join(cur.slug, dirname(toClean)));
	await files.rename(join(cur.slug, fromClean), join(cur.slug, toClean));
	const frames = cur.frames.map((f) => (f.file === fromClean ? { ...f, file: toClean } : f));
	return { workspace: await writeManifest(files, cur.slug, manifestOf(cur, frames)), file: toClean };
}

export async function deleteDesignFrame(files: ExtensionFiles, slug: string, file: string): Promise<DesignWorkspaceInfo> {
	const cur = await requireWorkspace(files, slug);
	const clean = cleanDesignFile(file);
	if (!clean) throw new Error(`invalid frame path: ${file}`);
	if (await files.stat(join(cur.slug, clean)).catch(() => null)) await files.remove(join(cur.slug, clean));
	return writeManifest(files, cur.slug, manifestOf(cur, cur.frames.filter((f) => f.file !== clean)));
}

/** Copies one HTML or image file into a workspace (or a new workspace named after the file). */
export async function importDesignFile(
	files: ExtensionFiles,
	opts: { workspace?: string; name: string; bytes: Uint8Array; width?: number; height?: number },
): Promise<{ workspace: DesignWorkspaceInfo; frame: DesignFrameLayout }> {
	const rawName = basename(opts.name.replace(/\\/g, "/")).replace(/[/\\:\0]/g, "-").trim();
	const kind = designFrameKind(rawName);
	if (!kind) throw new Error(`Cannot load "${rawName}": only HTML files (.html) and images (PNG, JPG, WebP, GIF, SVG, AVIF) are supported.`);
	if (opts.bytes.length > MAX_IMPORT_FILE_BYTES) throw new Error(`"${rawName}" is too large (${Math.round(opts.bytes.length / 1024 / 1024)} MB; max 25 MB).`);

	let cur = opts.workspace ? await readDesignWorkspace(files, opts.workspace) : undefined;
	if (!cur) {
		const stem = rawName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim() || "Imported Design";
		cur = await createDesignWorkspace(files, { name: stem, blank: false });
	}
	const file = await uniqueFileName(files, cur.slug, rawName);
	await files.write(join(cur.slug, file), opts.bytes, { expected: null });
	const pos = nextFramePosition(cur.frames, 80);
	const dims: { width: number; height: number; label?: string; preset?: DesignPreset } =
		kind === "image"
			? canvasImageSize(opts.width && opts.height ? { width: opts.width, height: opts.height } : readImageDimensions(opts.bytes, extname(file)))
			: await defaultFrameDimensions(files, cur.slug, file);
	const { label, preset } = dims;
	const frame: DesignFrameLayout = {
		file,
		kind,
		...(label ? { label } : {}),
		x: pos.x,
		y: pos.y,
		width: dims.width,
		height: dims.height,
		...(preset ? { preset } : {}),
	};
	const workspace = await writeManifest(files, cur.slug, manifestOf(cur, [...cur.frames, frame]));
	return { workspace, frame };
}

/**
 * Copies an owner-chosen folder (host dialog token) into a new workspace. The folder must contain `index.html` at its
 * root; nothing is copied otherwise. The host enforces 500 files / 100 MB and refuses symlinks.
 */
export async function importDesignFolder(host: ExtensionHost, token: string, customName?: string): Promise<DesignWorkspaceInfo> {
	if (!token || typeof token !== "string") throw new Error("A folder is required.");
	const imported = await host.importFiles(token, { maxFiles: MAX_IMPORT_FOLDER_FILES, maxBytes: MAX_IMPORT_FOLDER_BYTES });
	const entries = imported
		.map((f) => ({ rel: f.path.replace(/\\/g, "/").replace(/^\.?\/+/, ""), bytes: f.bytes }))
		.filter((f) => f.rel && !f.rel.split("/").some((part) => SKIP_FOLDER_ENTRIES.has(part) || part === ".." || (part.startsWith(".") && part !== ".well-known")));
	const folderName = folderNameOf(token, imported.map((f) => f.path));
	if (!entries.some((f) => f.rel === "index.html")) throw new Error(`Cannot load "${folderName}": the folder must contain an index.html file at its root.`);

	const displayName = (customName ?? "").trim().slice(0, 120) || folderName;
	const slug = await uniqueSlug(files(host), displayName);
	const fs = files(host);
	await fs.mkdir(slug);
	try {
		for (const f of entries) {
			if (f.rel === MANIFEST_FILE) continue;
			if (dirname(f.rel) !== ".") await fs.mkdir(join(slug, dirname(f.rel)));
			await fs.write(join(slug, f.rel), f.bytes);
		}
		const dims = await defaultFrameDimensions(fs, slug, "index.html");
		const now = Date.now();
		const frame: DesignFrameLayout = { file: "index.html", kind: "html", label: dims.label ?? displayName, x: 0, y: 0, width: dims.width, height: dims.height, ...(dims.preset ? { preset: dims.preset } : {}) };
		return await writeManifest(fs, slug, { name: displayName, createdAt: now, updatedAt: now, indexed: true, frames: [frame] });
	} catch (e) {
		await fs.remove(slug, { recursive: true }).catch(() => undefined);
		throw e;
	}
}

const files = (host: ExtensionHost) => host.files;

/** The chosen folder's display name: the token's last path segment when it is a path, else "Design". */
function folderNameOf(token: string, paths: string[]): string {
	const fromToken = token.includes("/") ? basename(token.replace(/\/+$/, "")) : "";
	if (fromToken && !/^[0-9a-f-]{16,}$/i.test(fromToken)) return fromToken;
	const top = paths.find((p) => p.includes("/"))?.split("/")[0];
	return top && paths.every((p) => p.startsWith(`${top}/`)) ? top : "Design";
}

async function readText(fs: ExtensionFiles, rel: string, max: number): Promise<{ text?: string; binary: boolean; truncated: boolean; stat: { size: number; mtimeMs: number } } | undefined> {
	const st = await isFile(fs, rel);
	if (!st) return undefined;
	const bytes = await fs.read(rel);
	const head = bytes.subarray(0, Math.min(bytes.length, max));
	if (head.subarray(0, 8192).includes(0)) return { binary: true, truncated: false, stat: st };
	return { text: decodeUtf8(head), binary: false, truncated: st.size > max, stat: st };
}

/** Reads an HTML frame and its local relative assets (CSS, images, fonts), bounded by count and bytes. */
export async function bundleWorkspaceFrame(
	fs: ExtensionFiles,
	slug: string,
	rel: string,
	opts: { maxAssets?: number; maxTotalBytes?: number } = {},
): Promise<DesignBundle | undefined> {
	const dir = await resolveWorkspaceDir(fs, slug);
	const cleaned = cleanDesignFile(rel);
	if (!dir || !cleaned) return undefined;
	const maxAssets = opts.maxAssets ?? 60;
	const maxTotalBytes = opts.maxTotalBytes ?? 64 * 1024 * 1024;
	const doc = await readText(fs, join(dir, cleaned), MAX_EDIT);
	if (!doc || doc.binary || doc.text === undefined) return undefined;
	const assets: Record<string, { mime: string; data: string }> = {};
	const tracked = [`${Math.round(doc.stat.mtimeMs)}:${doc.stat.size}`];
	const queue = collectRelativeAssets(doc.text, cleaned);
	const visited = new Set<string>();
	let totalBytes = encodeUtf8(doc.text).length;
	let truncated = doc.truncated;

	while (queue.length && Object.keys(assets).length < maxAssets) {
		const assetRel = queue.shift()!;
		if (visited.has(assetRel)) continue;
		visited.add(assetRel);
		const st = await isFile(fs, join(dir, assetRel));
		if (!st) continue;
		if (totalBytes + st.size > maxTotalBytes) {
			truncated = true;
			continue;
		}
		const ext = extname(assetRel).toLowerCase();
		const mime = DESIGN_MIME[ext];
		if (!mime) continue;
		try {
			const bytes = await fs.read(join(dir, assetRel));
			totalBytes += bytes.length;
			tracked.push(`${Math.round(st.mtimeMs)}:${st.size}`);
			assets[assetRel] = { mime, data: bytesToBase64(bytes) };
			if (ext === ".css") {
				for (const u of extractCssUrls(decodeUtf8(bytes))) {
					const nested = resolveRelativeAsset(assetRel, u);
					if (nested && !visited.has(nested)) queue.push(nested);
				}
			}
		} catch {
			// skip unreadable asset
		}
	}
	return { file: cleaned, html: doc.text, assets, ...(truncated ? { truncated: true } : {}), etag: tracked.join("|") };
}

/** Builds a self-contained single-file HTML export with local CSS and image/font assets inlined. */
export async function exportWorkspaceFrame(fs: ExtensionFiles, slug: string, rel: string): Promise<{ name: string; html: string } | undefined> {
	const bundle = await bundleWorkspaceFrame(fs, slug, rel);
	if (!bundle) return undefined;
	const dataUrls: Record<string, string> = {};
	for (const [assetRel, info] of Object.entries(bundle.assets)) {
		if (!assetRel.toLowerCase().endsWith(".css")) dataUrls[assetRel] = `data:${info.mime};base64,${info.data}`;
	}
	const cssTextByPath: Record<string, string> = {};
	for (const [assetRel, info] of Object.entries(bundle.assets)) {
		if (assetRel.toLowerCase().endsWith(".css")) cssTextByPath[assetRel] = rewriteCssUrls(decodeUtf8(base64ToBytes(info.data)), assetRel, dataUrls);
	}
	let out = bundle.html;
	out = out.replace(/<link\b([^>]*?)>/gi, (full, attrs: string) => {
		if (!/rel\s*=\s*["']?stylesheet/i.test(attrs)) return full;
		const hm = /href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(attrs);
		const href = hm?.[1] ?? hm?.[2] ?? hm?.[3];
		const resolved = href ? resolveRelativeAsset(bundle.file, href) : undefined;
		if (!resolved || cssTextByPath[resolved] === undefined) return full;
		return `<style>\n${cssTextByPath[resolved]}\n</style>`;
	});
	out = out.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_m, open: string, css: string, close: string) => `${open}${rewriteCssUrls(css, bundle.file, dataUrls)}${close}`);
	out = out.replace(/(\bstyle\s*=\s*)(?:"([^"]*url\([^"]*)"|'([^']*url\([^']*)')/gi, (_m, prefix: string, dq?: string, sq?: string) => {
		const q = dq !== undefined ? '"' : "'";
		const rewritten = rewriteCssUrls(dq ?? sq ?? "", bundle.file, dataUrls);
		return `${prefix}${q}${q === '"' ? rewritten.replace(/"/g, "'") : rewritten.replace(/'/g, '"')}${q}`;
	});
	out = out.replace(/(\b(?:src|poster|xlink:href)\s*=\s*)(["'])([^"']+)\2/gi, (full, prefix: string, q: string, raw: string) => {
		const resolved = resolveRelativeAsset(bundle.file, raw);
		return resolved && dataUrls[resolved] ? `${prefix}${q}${dataUrls[resolved]}${q}` : full;
	});
	return { name: basename(bundle.file), html: out };
}

export function exportFileName(file: string, format: DesignExportFormat): string {
	const base = basename(file.replace(/\\/g, "/")).replace(/[\0-\x1f\x7f]/g, "").trim();
	const stem = base.replace(/\.html?$/i, "").replace(/^\.+$/, "") || "design";
	return `${stem}.${format}`;
}

/** Renders an HTML frame to PDF or PNG bytes offline via the host renderer, using its artboard dimensions. */
export async function exportWorkspaceFrameFile(
	host: ExtensionHost,
	slug: string,
	file: string,
	format: DesignExportFormat,
	opts: { width?: number; height?: number; scale?: number } = {},
): Promise<{ bytes: Uint8Array; mime: string; name: string } | undefined> {
	const clean = cleanDesignFile(file);
	if (!clean || !isDesignHtmlFile(clean)) return undefined;
	const exported = await exportWorkspaceFrame(host.files, slug, clean);
	if (!exported) return undefined;
	const ws = await readDesignWorkspace(host.files, slug);
	const frame = ws?.frames.find((f) => f.file === clean);
	const meta = extractArtboardMeta(exported.html.slice(0, 64 * 1024));
	const width = clamp(Math.round(opts.width && opts.width > 0 ? opts.width : (frame?.width ?? meta.width ?? 1280)), 64, 10_000);
	const height = clamp(Math.round(opts.height && opts.height > 0 ? opts.height : (frame?.height ?? meta.height ?? 900)), 64, 10_000);
	const scale = clamp(Number(opts.scale) || 2, 1, 4);
	const bytes = await host.render({ html: exported.html, format, width, height, scale });
	if (bytes.length > MAX_EXPORT_BYTES) throw new Error(`exported ${format.toUpperCase()} is too large (${Math.round(bytes.length / (1024 * 1024))} MB)`);
	return { bytes, mime: format === "pdf" ? "application/pdf" : "image/png", name: exportFileName(clean, format) };
}

/** Writes an exported PDF or PNG into `<workspace>/exports/<name>`. */
export async function saveWorkspaceExport(fs: ExtensionFiles, slug: string, file: string, format: DesignExportFormat, bytes: Uint8Array): Promise<{ relativePath: string; name: string }> {
	const dir = await resolveWorkspaceDir(fs, slug);
	if (!dir) throw new Error("no such design workspace");
	const name = exportFileName(file, format);
	await fs.mkdir(join(dir, "exports"));
	await fs.write(join(dir, "exports", name), bytes);
	return { relativePath: join(dir, "exports", name), name };
}

/** Reads an image asset inside a workspace. */
export async function readWorkspaceAsset(fs: ExtensionFiles, slug: string, file: string): Promise<{ mime: string; data: string } | undefined> {
	const dir = await resolveWorkspaceDir(fs, slug);
	const clean = cleanDesignFile(file);
	if (!dir || !clean || !isDesignImageFile(clean)) return undefined;
	const mime = ASSET_MIME[extname(clean).toLowerCase()];
	if (!mime) return undefined;
	const st = await isFile(fs, join(dir, clean));
	if (!st || st.size > MAX_IMPORT_FILE_BYTES) return undefined;
	return { mime, data: bytesToBase64(await fs.read(join(dir, clean))) };
}
