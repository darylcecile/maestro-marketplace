// src/core/design.ts
var DESIGN_PRESETS = [
	{
		id: "auto",
		label: "Auto"
	},
	{
		id: "desktop",
		label: "Desktop",
		width: 1440,
		height: 900
	},
	{
		id: "tablet",
		label: "Tablet",
		width: 768,
		height: 1024
	},
	{
		id: "mobile",
		label: "Mobile",
		width: 390,
		height: 844
	},
	{
		id: "flyer-a4",
		label: "A4 Flyer",
		width: 794,
		height: 1123
	},
	{
		id: "flyer-letter",
		label: "US Letter",
		width: 816,
		height: 1056
	},
	{
		id: "square",
		label: "Square Post",
		width: 1080,
		height: 1080
	},
	{
		id: "story",
		label: "Story 9:16",
		width: 1080,
		height: 1920
	},
	{
		id: "slide",
		label: "Slide 16:9",
		width: 1280,
		height: 720
	}
];
var isDesignPreset = (v) => DESIGN_PRESETS.some((p) => p.id === v);
var DESIGN_IMAGE_RE = /\.(?:png|jpe?g|webp|gif|svg|avif|bmp|ico)$/i;
var DESIGN_HTML_RE = /\.html?$/i;
var isDesignImageFile = (file) => DESIGN_IMAGE_RE.test(file);
var isDesignHtmlFile = (file) => DESIGN_HTML_RE.test(file);
var designFrameKind = (file) => isDesignHtmlFile(file) ? "html" : isDesignImageFile(file) ? "image" : void 0;
var EMPTY_DESIGN = {
	open: false,
	files: [],
	pins: [],
	updatedAt: 0
};
var VOID_TAGS = /* @__PURE__ */ new Set([
	"area",
	"base",
	"br",
	"col",
	"embed",
	"hr",
	"img",
	"input",
	"link",
	"meta",
	"param",
	"source",
	"track",
	"wbr"
]);
var RAW_TAGS = /* @__PURE__ */ new Set([
	"script",
	"style",
	"textarea",
	"title"
]);
var MAX_FILES = 30;
var MAX_PINS = 50;
var cleanLine = (v, max) => typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f-\u009f]+/g, " ").trim().slice(0, max) : "";
var cleanBlock = (v, max) => typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]+/g, "").trim().slice(0, max) : "";
var cleanNum = (v, min = -1e5, max = 1e5) => typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v * 100) / 100)) : void 0;
var cleanRect = (raw) => {
	if (!raw || typeof raw !== "object") return void 0;
	const r = raw;
	const x = cleanNum(r.x);
	const y = cleanNum(r.y);
	const width = cleanNum(r.width, 0);
	const height = cleanNum(r.height, 0);
	if (x === void 0 || y === void 0 || width === void 0 || height === void 0) return void 0;
	return {
		x,
		y,
		width,
		height
	};
};
var cleanRecord = (raw, maxEntries, maxVal) => {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return void 0;
	const out = {};
	let count = 0;
	for (const [k, v] of Object.entries(raw)) {
		if (count >= maxEntries) break;
		const key = cleanLine(k, 80);
		const val = cleanLine(v, maxVal);
		if (!key || !val) continue;
		out[key] = val;
		count++;
	}
	return count ? out : void 0;
};
var cleanLines = (raw) => {
	if (!raw || typeof raw !== "object") return void 0;
	const r = raw;
	const start = typeof r.start === "number" && Number.isInteger(r.start) && r.start > 0 ? r.start : void 0;
	const end = typeof r.end === "number" && Number.isInteger(r.end) && r.end >= (start ?? 1) ? r.end : start;
	return start !== void 0 ? {
		start,
		end
	} : void 0;
};
/** Normalizes a relative POSIX file path for a design artboard; rejects traversal and absolute paths. */
function cleanDesignFile(raw) {
	if (typeof raw !== "string") return void 0;
	const norm = raw.trim().replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+/g, "/");
	if (!norm || norm.length > 400 || norm.startsWith("/") || /^[A-Za-z]:/.test(norm)) return void 0;
	if (norm.split("/").some((p) => !p || p === "." || p === ".." || /[\u0000-\u001f\u007f]/.test(p))) return void 0;
	return norm;
}
var cleanTarget = (raw, source) => {
	if (source === "browser") {
		const url = cleanLine(raw, 2e3);
		return /^https?:\/\//i.test(url) ? url : void 0;
	}
	return cleanDesignFile(raw) ?? (/^https?:\/\//i.test(cleanLine(raw, 2e3)) ? cleanLine(raw, 2e3) : void 0);
};
function sanitizeSelection(raw) {
	if (!raw || typeof raw !== "object") return void 0;
	const r = raw;
	const source = r.source === "browser" ? "browser" : "canvas";
	const file = cleanTarget(r.file, source);
	const tag = cleanLine(r.tag, 40).toLowerCase();
	const selector = cleanLine(r.selector, 300);
	if (!file || !tag || !selector) return void 0;
	const nodeId = typeof r.nodeId === "string" && /^(?:n|dyn)\d{1,6}$/.test(r.nodeId) ? r.nodeId : void 0;
	const id = cleanLine(r.id, 120) || void 0;
	const classes = Array.isArray(r.classes) ? r.classes.map((c) => cleanLine(c, 80)).filter(Boolean).slice(0, 30) : [];
	const lines = cleanLines(r.lines);
	const text = cleanBlock(r.text, 600) || void 0;
	const html = cleanBlock(r.html, 1600) || void 0;
	const attrs = cleanRecord(r.attrs, 24, 300);
	const styles = cleanRecord(r.styles, 80, 300);
	const rect = cleanRect(r.rect);
	const workspace = source === "canvas" ? cleanWorkspaceSlug(r.workspace) : void 0;
	return {
		file,
		...workspace ? { workspace } : {},
		...nodeId ? { nodeId } : {},
		tag,
		...id ? { id } : {},
		classes,
		selector,
		...lines ? { lines } : {},
		...text ? { text } : {},
		...html ? { html } : {},
		...attrs ? { attrs } : {},
		...styles ? { styles } : {},
		...rect ? { rect } : {},
		source
	};
}
function sanitizePin(raw) {
	if (!raw || typeof raw !== "object") return void 0;
	const r = raw;
	const source = r.source === "browser" ? "browser" : "canvas";
	const id = cleanLine(r.id, 64);
	const file = cleanTarget(r.file, source);
	const tag = cleanLine(r.tag, 40).toLowerCase();
	const selector = cleanLine(r.selector, 300);
	const note = cleanBlock(r.note, 2e3);
	if (!id || !file || !tag || !selector || !note) return void 0;
	const nodeId = typeof r.nodeId === "string" && /^(?:n|dyn)\d{1,6}$/.test(r.nodeId) ? r.nodeId : void 0;
	const lines = cleanLines(r.lines);
	const text = cleanBlock(r.text, 400) || void 0;
	const html = cleanBlock(r.html, 1200) || void 0;
	const styles = cleanRecord(r.styles, 24, 160);
	const x = cleanNum(r.x, -1e4, 5e4) ?? 0;
	const y = cleanNum(r.y, -1e4, 5e4) ?? 0;
	const rect = cleanRect(r.rect);
	const at = typeof r.at === "number" && Number.isFinite(r.at) && r.at > 0 ? Math.round(r.at) : Date.now();
	const workspace = source === "canvas" ? cleanWorkspaceSlug(r.workspace) : void 0;
	return {
		id,
		file,
		...workspace ? { workspace } : {},
		...nodeId ? { nodeId } : {},
		tag,
		selector,
		...lines ? { lines } : {},
		...text ? { text } : {},
		...html ? { html } : {},
		...styles ? { styles } : {},
		note,
		x,
		y,
		...rect ? { rect } : {},
		source,
		at
	};
}
/** Validates a workspace folder slug under `agents/<agent>/designs/`. No slashes, dots-only, or leading dot. */
function cleanWorkspaceSlug(raw) {
	if (typeof raw !== "string") return void 0;
	const s = raw.trim();
	if (!s || s.length > 80 || s.startsWith(".") || s.includes("/") || s.includes("\\") || s.includes("..") || /[\u0000-\u001f\u007f]/.test(s)) return void 0;
	return s;
}
/** Turns a human workspace title into a clean directory slug. */
function slugifyWorkspaceName(raw, fallback = "design") {
	return raw.trim().toLowerCase().replace(/\.html?$/i, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64) || fallback;
}
/** Places a new frame neatly to the right of existing frames on the canvas. */
function nextFramePosition(frames, gap = 80) {
	if (!frames.length) return {
		x: 0,
		y: 0
	};
	let right = -1e400;
	let top = 0;
	for (const f of frames) {
		const edge = f.x + f.width;
		if (edge > right) {
			right = edge;
			top = f.y;
		}
	}
	return {
		x: Math.round(right + gap),
		y: Math.round(top)
	};
}
function sanitizeFrameLayout(raw) {
	if (!raw || typeof raw !== "object") return void 0;
	const r = raw;
	const file = cleanDesignFile(r.file);
	if (!file) return void 0;
	const detected = designFrameKind(file);
	const kind = r.kind === "html" || r.kind === "image" ? r.kind : detected;
	if (!kind) return void 0;
	const x = cleanNum(r.x, -5e4, 5e4) ?? 0;
	const y = cleanNum(r.y, -5e4, 5e4) ?? 0;
	const width = Math.max(80, Math.min(8e3, cleanNum(r.width, 80, 8e3) ?? (kind === "image" ? 640 : 1280)));
	const height = Math.max(80, Math.min(8e3, cleanNum(r.height, 80, 8e3) ?? (kind === "image" ? 480 : 900)));
	const label = cleanLine(r.label, 120) || void 0;
	const preset = isDesignPreset(r.preset) ? r.preset : void 0;
	return {
		file,
		kind,
		...label ? { label } : {},
		x,
		y,
		width,
		height,
		...preset ? { preset } : {}
	};
}
function sanitizeWorkspaceManifest(raw, fallbackName) {
	const now = Date.now();
	const r = raw && typeof raw === "object" ? raw : {};
	const name = cleanLine(r.name, 120) || fallbackName;
	const createdAt = typeof r.createdAt === "number" && Number.isFinite(r.createdAt) && r.createdAt > 0 ? Math.round(r.createdAt) : now;
	const updatedAt = typeof r.updatedAt === "number" && Number.isFinite(r.updatedAt) && r.updatedAt > 0 ? Math.round(r.updatedAt) : now;
	const indexed = r.indexed === true ? true : void 0;
	const seen = /* @__PURE__ */ new Set();
	const frames = [];
	if (Array.isArray(r.frames)) for (const item of r.frames) {
		const f = sanitizeFrameLayout(item);
		if (!f || seen.has(f.file)) continue;
		seen.add(f.file);
		frames.push(f);
		if (frames.length >= MAX_FILES) break;
	}
	return {
		name,
		createdAt,
		updatedAt,
		...indexed ? { indexed } : {},
		frames
	};
}
function sanitizeDesignState(raw, base = EMPTY_DESIGN) {
	if (!raw || typeof raw !== "object") return { ...base };
	const r = raw;
	const workspace = r.workspace === null ? void 0 : r.workspace !== void 0 ? cleanWorkspaceSlug(r.workspace) : base.workspace;
	const files = Array.isArray(r.files) ? [...new Set(r.files.map(cleanDesignFile).filter((f) => Boolean(f)))].slice(0, MAX_FILES) : [...base.files];
	let activeFile = r.activeFile === null ? void 0 : r.activeFile !== void 0 ? cleanDesignFile(r.activeFile) : base.activeFile;
	if (activeFile && !files.includes(activeFile)) files.unshift(activeFile);
	if (r.activeFile !== null && !activeFile && files.length) activeFile = files[0];
	const preset = r.preset === null ? void 0 : isDesignPreset(r.preset) ? r.preset : base.preset;
	const selection = r.selection === null ? void 0 : r.selection !== void 0 ? sanitizeSelection(r.selection) : base.selection;
	const pins = Array.isArray(r.pins) ? r.pins.map(sanitizePin).filter((p) => Boolean(p)).slice(0, MAX_PINS) : [...base.pins];
	return {
		open: typeof r.open === "boolean" ? r.open : base.open,
		...workspace ? { workspace } : {},
		files,
		...activeFile ? { activeFile } : {},
		...preset ? { preset } : {},
		...selection ? { selection } : {},
		pins,
		updatedAt: Date.now()
	};
}
function buildLineIndex(src) {
	const starts = [0];
	for (let i = 0; i < src.length; i++) if (src.charCodeAt(i) === 10) starts.push(i + 1);
	return starts;
}
function lineAt(starts, offset) {
	let lo = 0;
	let hi = starts.length - 1;
	while (lo <= hi) {
		const mid = lo + hi >> 1;
		if (starts[mid] <= offset) lo = mid + 1;
		else hi = mid - 1;
	}
	return Math.max(1, hi + 1);
}
function decodeHtmlEntities(text) {
	if (!text.includes("&")) return text;
	return text.replace(/&#x([0-9a-f]+);?/gi, (_, hex) => {
		const cp = Number.parseInt(hex, 16);
		return cp > 0 && cp <= 1114111 ? String.fromCodePoint(cp) : "";
	}).replace(/&#([0-9]+);?/g, (_, dec) => {
		const cp = Number.parseInt(dec, 10);
		return cp > 0 && cp <= 1114111 ? String.fromCodePoint(cp) : "";
	}).replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, "\"").replace(/&apos;/gi, "'");
}
function escapeHtmlText(text) {
	return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escapeHtmlAttr(text) {
	return escapeHtmlText(text).replace(/"/g, "&quot;");
}
var isWsCode = (c) => c === 32 || c === 9 || c === 10 || c === 13 || c === 12;
var isAsciiAlpha = (c) => c >= 65 && c <= 90 || c >= 97 && c <= 122;
var isTagNameCode = (c) => c >= 65 && c <= 90 || c >= 97 && c <= 122 || c >= 48 && c <= 57 || c === 58 || c === 95 || c === 45;
var isAttrNameEnd = (c) => isWsCode(c) || c === 61 || c === 47 || c === 62 || c === 34 || c === 39;
/** Appends normalized plain text from a raw text span (no nested elements) up to `limit` chars. */
function appendSpanText(html, start, end, acc, limit) {
	let out = acc;
	let i = start;
	while (i < end && out.length < limit) {
		const c = html.charCodeAt(i);
		if (c === 60 && html.startsWith("<!--", i)) {
			const close = html.indexOf("-->", i + 4);
			i = close < 0 || close + 3 > end ? end : close + 3;
			continue;
		}
		if (isWsCode(c)) {
			if (out.length > 0 && out.charCodeAt(out.length - 1) !== 32) out += " ";
			i++;
			while (i < end && isWsCode(html.charCodeAt(i))) i++;
			continue;
		}
		const runStart = i;
		i++;
		while (i < end) {
			const ch = html.charCodeAt(i);
			if (isWsCode(ch) || ch === 60 && html.startsWith("<!--", i)) break;
			i++;
		}
		const remaining = limit - out.length;
		const run = html.slice(runStart, Math.min(i, runStart + remaining + 32));
		out += run.includes("&") ? decodeHtmlEntities(run) : run;
	}
	return out;
}
/**
* Parses HTML with exact UTF-16 character offsets and 1-indexed line numbers for every element and
* attribute. Pure JS with zero dependencies; handles comments, doctypes, raw-text elements
* (<style>/<script>/<textarea>/<title>), void elements, and self-closing SVG tags.
*/
function parseHtmlSource(html) {
	const lineStarts = buildLineIndex(html);
	const roots = [];
	const nodes = [];
	const byId = /* @__PURE__ */ new Map();
	const stack = [];
	let i = 0;
	const n = html.length;
	const skipWs = () => {
		while (i < n && isWsCode(html.charCodeAt(i))) i++;
	};
	const closeNode = (node, closeStart, closeEnd) => {
		if (closeStart !== void 0 && closeEnd !== void 0) {
			node.closeStart = closeStart;
			node.closeEnd = closeEnd;
			node.end = closeEnd;
		} else node.end = node.children.length ? node.children[node.children.length - 1].end : node.openEnd;
		node.lineEnd = lineAt(lineStarts, Math.max(node.start, node.end - 1));
		if (!RAW_TAGS.has(node.tag) && !node.void && !node.selfClosing) {
			const innerEnd = node.closeStart ?? node.end;
			const LIMIT = 124;
			let acc = "";
			let cursor = node.openEnd;
			for (let ci = 0; ci < node.children.length && acc.length < LIMIT; ci++) {
				const child = node.children[ci];
				if (child.start > cursor) acc = appendSpanText(html, cursor, child.start, acc, LIMIT);
				if (child.textPreview && acc.length < LIMIT) {
					if (acc.length > 0 && acc.charCodeAt(acc.length - 1) !== 32) acc += " ";
					acc += child.textPreview;
				}
				cursor = Math.max(cursor, child.end);
			}
			if (cursor < innerEnd && acc.length < LIMIT) acc = appendSpanText(html, cursor, innerEnd, acc, LIMIT);
			node.textPreview = acc.trim().slice(0, 120);
		}
	};
	while (i < n) {
		const lt = html.indexOf("<", i);
		if (lt < 0) break;
		i = lt;
		const next = i + 1 < n ? html.charCodeAt(i + 1) : 0;
		if (next === 33 && html.startsWith("<!--", i)) {
			if (html.startsWith("<!-->", i)) {
				i += 5;
				continue;
			}
			if (html.startsWith("<!--->", i)) {
				i += 6;
				continue;
			}
			const end = html.indexOf("-->", i + 4);
			i = end < 0 ? n : end + 3;
			continue;
		}
		if (next === 33 || next === 63) {
			const end = html.indexOf(">", i + 2);
			i = end < 0 ? n : end + 1;
			continue;
		}
		if (next === 47) {
			const closeStart = i;
			i += 2;
			const nameStart = i;
			while (i < n && isTagNameCode(html.charCodeAt(i))) i++;
			const tag = html.slice(nameStart, i).toLowerCase();
			const gt = html.indexOf(">", i);
			const closeEnd = gt < 0 ? n : gt + 1;
			i = closeEnd;
			if (!tag) continue;
			let match = -1;
			for (let s = stack.length - 1; s >= 0; s--) if (stack[s].tag === tag) {
				match = s;
				break;
			}
			if (match >= 0) {
				while (stack.length - 1 > match) closeNode(stack.pop());
				closeNode(stack.pop(), closeStart, closeEnd);
			}
			continue;
		}
		if (!isAsciiAlpha(next)) {
			i++;
			continue;
		}
		const openStart = i;
		i++;
		const nameStart = i;
		while (i < n && isTagNameCode(html.charCodeAt(i))) i++;
		const tag = html.slice(nameStart, i).toLowerCase();
		const attrs = [];
		let selfClosing = false;
		let openInsert = i;
		while (i < n) {
			skipWs();
			if (i >= n) break;
			const c = html.charCodeAt(i);
			if (c === 62) {
				openInsert = i;
				i++;
				break;
			}
			if (c === 47 && html.charCodeAt(i + 1) === 62) {
				selfClosing = true;
				openInsert = i;
				i += 2;
				break;
			}
			const aStart = i;
			while (i < n && !isAttrNameEnd(html.charCodeAt(i))) i++;
			const aNameEnd = i;
			const aName = html.slice(aStart, aNameEnd);
			if (!aName) {
				i++;
				continue;
			}
			skipWs();
			let aValue = "";
			let valStart;
			let valEnd;
			let quote;
			if (i < n && html.charCodeAt(i) === 61) {
				i++;
				skipWs();
				const q = i < n ? html.charCodeAt(i) : 0;
				if (q === 34 || q === 39) {
					quote = q === 34 ? "\"" : "'";
					i++;
					valStart = i;
					const closeQ = html.indexOf(quote, i);
					valEnd = closeQ < 0 ? n : closeQ;
					aValue = html.slice(valStart, valEnd);
					i = closeQ < 0 ? n : closeQ + 1;
				} else {
					valStart = i;
					while (i < n) {
						const vc = html.charCodeAt(i);
						if (isWsCode(vc) || vc === 62) break;
						i++;
					}
					valEnd = i;
					aValue = html.slice(valStart, valEnd);
				}
			}
			attrs.push({
				name: aName.toLowerCase(),
				value: decodeHtmlEntities(aValue),
				start: aStart,
				end: i,
				nameStart: aStart,
				nameEnd: aNameEnd,
				valStart,
				valEnd,
				quote
			});
		}
		const openEnd = i;
		const isVoid = VOID_TAGS.has(tag);
		const parent = stack[stack.length - 1];
		const nodeId = `n${nodes.length}`;
		const node = {
			nodeId,
			tag,
			...parent ? { parentId: parent.nodeId } : {},
			start: openStart,
			end: openEnd,
			openStart,
			openEnd,
			openInsert,
			selfClosing,
			void: isVoid,
			lineStart: lineAt(lineStarts, openStart),
			lineEnd: lineAt(lineStarts, Math.max(openStart, openEnd - 1)),
			attrs,
			children: [],
			textPreview: ""
		};
		nodes.push(node);
		byId.set(nodeId, node);
		if (parent) parent.children.push(node);
		else roots.push(node);
		if (isVoid || selfClosing) continue;
		if (RAW_TAGS.has(tag)) {
			const re = new RegExp(`</${tag}(?=[\\s/>]|$)`, "gi");
			re.lastIndex = i;
			const m = re.exec(html);
			if (m) {
				const gt = html.indexOf(">", m.index + m[0].length);
				const closeEnd = gt < 0 ? n : gt + 1;
				closeNode(node, m.index, closeEnd);
				i = closeEnd;
			} else {
				closeNode(node, n, n);
				i = n;
			}
			continue;
		}
		stack.push(node);
	}
	while (stack.length) closeNode(stack.pop());
	return {
		roots,
		nodes,
		byId,
		lineStarts
	};
}
/** Reads `<meta name="pine-artboard" content="1080x1350" data-label="Flyer">` if present. */
function extractArtboardMeta(html, preParsed) {
	const parsed = preParsed ?? parseHtmlSource(html);
	for (const node of parsed.nodes) {
		if (node.tag !== "meta") continue;
		if (node.attrs.find((a) => a.name === "name")?.value.trim().toLowerCase() !== "pine-artboard") continue;
		const content = node.attrs.find((a) => a.name === "content")?.value.trim() ?? "";
		const m = /^(\d{2,4})\s*[x×]\s*(\d{2,4})$/i.exec(content);
		const label = node.attrs.find((a) => a.name === "data-label" || a.name === "title")?.value.trim() || void 0;
		if (m) return {
			width: Math.min(4096, Math.max(200, Number(m[1]))),
			height: Math.min(4096, Math.max(200, Number(m[2]))),
			...label ? { label } : {}
		};
		return label ? { label } : {};
	}
	return {};
}
/** Resolves a relative URL against a design file's POSIX path (e.g. `designs/flyer.html` + `../img/a.png` -> `img/a.png`). */
function resolveRelativeAsset(baseFile, ref) {
	const trimmed = ref.trim();
	if (!trimmed || /^(?:https?:|data:|blob:|mailto:|tel:|#|javascript:|vbscript:|\/\/)/i.test(trimmed)) return void 0;
	const cleanRef = trimmed.split(/[?#]/)[0];
	if (!cleanRef || cleanRef.startsWith("/")) return void 0;
	const dirParts = baseFile.replace(/\\/g, "/").split("/").slice(0, -1);
	for (const seg of cleanRef.replace(/\\/g, "/").split("/")) {
		if (!seg || seg === ".") continue;
		if (seg === "..") {
			if (!dirParts.length) return void 0;
			dirParts.pop();
		} else dirParts.push(seg);
	}
	return cleanDesignFile(dirParts.join("/"));
}
/** Collects every relative asset path referenced by an HTML document (`src`, `<link rel="stylesheet" href>`, CSS `url(...)`). */
function collectRelativeAssets(html, baseFile) {
	const found = /* @__PURE__ */ new Set();
	const parsed = parseHtmlSource(html);
	for (const node of parsed.nodes) {
		for (const attr of node.attrs) if (attr.name === "src" || attr.name === "poster" || attr.name === "xlink:href") {
			const p = resolveRelativeAsset(baseFile, attr.value);
			if (p) found.add(p);
		} else if (attr.name === "href" && node.tag === "link") {
			const rel = node.attrs.find((a) => a.name === "rel")?.value.toLowerCase() ?? "";
			if (!rel || rel.includes("stylesheet") || rel.includes("icon")) {
				const p = resolveRelativeAsset(baseFile, attr.value);
				if (p) found.add(p);
			}
		} else if (attr.name === "style" && attr.value.includes("url(")) for (const u of extractCssUrls(attr.value)) {
			const p = resolveRelativeAsset(baseFile, u);
			if (p) found.add(p);
		}
		if (node.tag === "style" && node.closeStart !== void 0) {
			const css = html.slice(node.openEnd, node.closeStart);
			for (const u of extractCssUrls(css)) {
				const p = resolveRelativeAsset(baseFile, u);
				if (p) found.add(p);
			}
		}
	}
	return [...found];
}
function extractCssUrls(css) {
	const urls = [];
	const re = /url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi;
	let m;
	while (m = re.exec(css)) if (m[2]) urls.push(m[2].trim());
	return urls;
}
function rewriteCssUrls(css, baseFile, assetMap) {
	return css.replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi, (full, q, raw) => {
		const resolved = resolveRelativeAsset(baseFile, raw);
		if (!resolved || !Object.hasOwn(assetMap, resolved)) return full;
		return `url(${q || "\""}${assetMap[resolved]}${q || "\""})`;
	});
}
/** Concise lines appended to `<pine-note>` (contextNote) when the Design pane is active or has selection/pins. */
function formatDesignNote(state, workspaceDir) {
	if (!state) return void 0;
	if (!state.open && !state.selection && !state.pins.length) return void 0;
	const lines = [];
	if (state.open) {
		const ws = state.workspace ? ` on workspace "${state.workspace}"${workspaceDir ? ` (${workspaceDir})` : ""}` : "";
		const active = state.activeFile ? `, focused frame: ${state.activeFile}` : "";
		const others = state.files.filter((f) => f !== state.activeFile);
		const more = others.length ? ` (other frames on canvas: ${others.slice(0, 6).join(", ")}${others.length > 6 ? ` +${others.length - 6}` : ""})` : "";
		lines.push(`Design pane is open${ws}${active}${more}.`);
	}
	if (state.selection) {
		const s = state.selection;
		const loc = s.lines ? ` (lines ${s.lines.start}–${s.lines.end})` : "";
		const txt = s.text ? ` — "${s.text.replace(/\s+/g, " ").slice(0, 120)}"` : "";
		lines.push(`Selected element in design pane: <${s.tag}> \`${s.selector}\` in ${designLocation({
			file: s.file,
			workspace: s.workspace
		})}${loc}${txt}. Call design with action "status" for its full HTML and computed styles.`);
	}
	if (state.pins.length) lines.push(`Design pane has ${state.pins.length} pinned annotation${state.pins.length === 1 ? "" : "s"} waiting. Call design with action "status" to read all pins, and action "clear_pins" after applying them.`);
	return lines.join("\n");
}
/** Detailed structured summary returned by the agent's `design` tool (`action: "status"`). */
function formatDesignStatus(state, workspaceDir) {
	const out = [];
	out.push(`Design pane: ${state.open ? "open" : "closed"}`);
	if (state.workspace) out.push(`Workspace: ${state.workspace}${workspaceDir ? ` (${workspaceDir})` : ""}`);
	if (state.activeFile) out.push(`Focused frame: ${state.activeFile}`);
	if (state.preset) out.push(`Viewport preset: ${state.preset}`);
	if (state.files.length) out.push(`Frames on canvas: ${state.files.join(", ")}`);
	if (state.selection) {
		const s = state.selection;
		out.push("");
		out.push("## Selected element");
		out.push(`- File: ${designLocation({
			file: s.file,
			workspace: s.workspace
		})}${s.lines ? ` (lines ${s.lines.start}–${s.lines.end})` : ""}`);
		out.push(`- Selector: ${s.selector} (<${s.tag}>${s.id ? `#${s.id}` : ""}${s.classes.length ? `.${s.classes.join(".")}` : ""})`);
		if (s.rect) out.push(`- Box: ${Math.round(s.rect.width)}×${Math.round(s.rect.height)} at (${Math.round(s.rect.x)}, ${Math.round(s.rect.y)})`);
		if (s.text) out.push(`- Text: ${s.text}`);
		if (s.attrs && Object.keys(s.attrs).length) out.push(`- Attributes: ${Object.entries(s.attrs).map(([k, v]) => `${k}="${v}"`).join(" ")}`);
		if (s.styles && Object.keys(s.styles).length) out.push(`- Computed styles: ${Object.entries(s.styles).map(([k, v]) => `${k}: ${v}`).join("; ")}`);
		if (s.html) out.push(`- HTML:\n\`\`\`html\n${s.html}\n\`\`\``);
	} else out.push("\nNo element currently selected.");
	if (state.pins.length) {
		out.push("");
		out.push(`## Pinned annotations (${state.pins.length})`);
		state.pins.forEach((p, i) => {
			const loc = p.lines ? ` (lines ${p.lines.start}–${p.lines.end})` : "";
			out.push(`${i + 1}. [${p.id}] ${designLocation({
				file: p.file,
				workspace: p.workspace
			})}${loc} — \`${p.selector}\` (<${p.tag}>): ${p.note}`);
			if (p.text) out.push(`   Text: "${p.text.replace(/\s+/g, " ").slice(0, 140)}"`);
			if (p.html) out.push(`   HTML: ${p.html.replace(/\s+/g, " ").slice(0, 240)}`);
		});
	}
	return out.join("\n");
}
/** Workspace-qualified location of a canvas pin or selection (Maestro: files are workspace-relative). */
function designLocation(t, sep = ":") {
	const file = t.workspace ? `${t.workspace}/${t.file}` : t.file;
	return t.lines ? `${file}${sep}${t.lines.start}-${t.lines.end}` : file;
}
/** Inline Markdown code that survives backticks in the value. */
function md(value) {
	const runs = value.match(/`+/g) ?? [];
	const fence = "`".repeat(Math.max(0, ...runs.map((r) => r.length)) + 1);
	const pad = value.startsWith("`") || value.endsWith("`") ? " " : "";
	return `${fence}${pad}${value}${pad}${fence}`;
}
/** Backslash-escapes `\\`, `<` and `&` so a note's literal HTML and entities show as typed (raw HTML is skipped by the chat). */
function literalHtml(text) {
	return text.replace(/[\\<&]/g, (c) => `\\${c}`);
}
/**
* Formats pinned annotations (and an optional pointed-out selection) into a message prefix for the agent. The same
* text is the owner's chat post, so tags and snippets are inline code and multi-line notes stay quoted lines.
*/
function formatDesignPinsForPrompt(pins, selection) {
	const blocks = [];
	if (pins.length) blocks.push(["[Design annotations]", ...pins.map((p, i) => {
		const text = p.text ? ` | text: ${md(p.text.replace(/\s+/g, " ").slice(0, 100))}` : "";
		const note = p.note.split(/\r?\n/).map((line) => `   > ${literalHtml(line)}`).join("  \n");
		return `${i + 1}. ${md(designLocation(p))} ${md(p.selector)} (${md(`<${p.tag}>`)})${text}  \n   Note:\n${note}`;
	})].join("\n"));
	else if (selection) {
		const text = selection.text ? ` | text: ${md(selection.text.replace(/\s+/g, " ").slice(0, 120))}` : "";
		blocks.push(`[Design selection] ${md(designLocation(selection))} ${md(selection.selector)} (${md(`<${selection.tag}>`)})${text}`);
	}
	return blocks.join("\n\n");
}
/** Clean starter HTML template when the owner creates a new blank artboard from the Design pane. */
function blankDesignHtml(title = "Untitled Design", preset = "desktop") {
	const info = DESIGN_PRESETS.find((p) => p.id === preset);
	return `<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8" />
	<meta name="viewport" content="width=device-width, initial-scale=1" />${info?.width && info?.height ? `\n\t<meta name="pine-artboard" content="${info.width}x${info.height}" data-label="${escapeHtmlAttr(title)}" />` : ""}
	<title>${escapeHtmlText(title)}</title>
	<style>
		:root {
			--bg: #faf9f6;
			--surface: #ffffff;
			--ink: #18181b;
			--muted: #52525b;
			--accent: #0f766e;
			--border: #e4e4e7;
		}
		* { box-sizing: border-box; }
		body {
			margin: 0;
			min-height: 100vh;
			display: grid;
			place-items: center;
			padding: 48px;
			background: var(--bg);
			color: var(--ink);
			font-family: system-ui, -apple-system, sans-serif;
		}
		.card {
			max-width: 640px;
			width: 100%;
			padding: 48px;
			background: var(--surface);
			border: 1px solid var(--border);
			border-radius: 20px;
		}
		.eyebrow {
			margin: 0 0 12px;
			font-size: 13px;
			font-weight: 600;
			letter-spacing: 0.08em;
			text-transform: uppercase;
			color: var(--accent);
		}
		h1 {
			margin: 0 0 16px;
			font-size: 40px;
			line-height: 1.1;
			letter-spacing: -0.02em;
		}
		p {
			margin: 0;
			font-size: 18px;
			line-height: 1.6;
			color: var(--muted);
		}
	</style>
</head>
<body>
	<main class="card">
		<p class="eyebrow">Design Canvas</p>
		<h1>${escapeHtmlText(title)}</h1>
		<p>Click any element to inspect or edit it directly, drop a pin to annotate it, or ask the agent to redesign this page.</p>
	</main>
</body>
</html>
`;
}
// src/domain/bytes.ts
var encoder = new TextEncoder();
var decoder = new TextDecoder("utf-8", { ignoreBOM: true });
var encodeUtf8 = (text) => encoder.encode(text);
var decodeUtf8 = (bytes) => decoder.decode(bytes);
function bytesToBase64(bytes) {
	let out = "";
	for (let i = 0; i < bytes.length; i += 32768) out += String.fromCharCode(...bytes.subarray(i, i + 32768));
	return btoa(out);
}
function base64ToBytes(base64) {
	const raw = atob(base64);
	const out = new Uint8Array(raw.length);
	for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
	return out;
}
// src/domain/state.ts
var VIEW_KEY = "design";
var qualify = ({ workspace, ...rest }) => ({
	...rest,
	file: workspace ? `${workspace}/${rest.file}` : rest.file
});
function unqualify(t) {
	if (t.source === "browser" || /^https?:/i.test(t.file)) return t;
	const slash = t.file.indexOf("/");
	return slash > 0 ? {
		...t,
		workspace: t.file.slice(0, slash),
		file: t.file.slice(slash + 1)
	} : t;
}
function toExtensionSelection(s) {
	return {
		...qualify(s),
		source: s.source === "browser" ? "browser" : "canvas"
	};
}
function toExtensionPin(p) {
	const { id, ...rest } = p;
	return {
		...qualify(rest),
		source: p.source === "browser" ? "browser" : "canvas",
		pinId: id
	};
}
function fromExtensionSelection(s) {
	return s ? sanitizeSelection(unqualify(s)) : void 0;
}
function fromExtensionPin(p) {
	return sanitizePin(unqualify({
		...p,
		id: p.pinId
	}));
}
function contextToDesign(ctx) {
	const selection = fromExtensionSelection(ctx.selection);
	return {
		...selection ? { selection } : {},
		pins: ctx.pins.map(fromExtensionPin).filter((p) => Boolean(p))
	};
}
/** Pine `designOf`: the task's merged Design state. */
async function designOf(host) {
	const [view, ctx] = await Promise.all([host.state.get(VIEW_KEY), host.context.get()]);
	return {
		...sanitizeDesignState(view ?? EMPTY_DESIGN, {
			...EMPTY_DESIGN,
			files: [],
			pins: []
		}),
		...contextToDesign(ctx),
		pins: contextToDesign(ctx).pins
	};
}
/** Pine `setDesign`: applies a sanitized patch, persists both halves and emits `design.changed`. */
async function setDesign(host, patch, source) {
	const cur = await designOf(host);
	const next = sanitizeDesignState(patch, cur);
	const { selection, pins, ...view } = next;
	const r = patch ?? {};
	await host.state.set(VIEW_KEY, view);
	if ("selection" in r || "pins" in r) {
		const ctx = await host.context.get();
		await host.context.set({
			...ctx,
			selection: selection ? toExtensionSelection(selection) : null,
			pins: pins.map(toExtensionPin)
		});
	}
	host.emit("design.changed", {
		source,
		state: next
	});
	if (source === "agent" && "open" in r && typeof r.open === "boolean" && r.open !== cur.open) await (r.open ? host.view.open() : host.view.close());
	return next;
}
// src/domain/store.ts
var MANIFEST_FILE = "workspace.json";
var MAX_EDIT = 33554432;
var MAX_IMPORT_FILE_BYTES = 26214400;
var MAX_IMPORT_FOLDER_BYTES = 0x6400000;
var MAX_EXPORT_BYTES = 52428800;
var SKIP_FOLDER_ENTRIES = /* @__PURE__ */ new Set([
	".git",
	"node_modules",
	".DS_Store",
	"Thumbs.db",
	".pine",
	".maestro"
]);
var ASSET_MIME = {
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".webp": "image/webp",
	".gif": "image/gif",
	".svg": "image/svg+xml",
	".avif": "image/avif",
	".bmp": "image/bmp",
	".ico": "image/x-icon"
};
var DESIGN_MIME = {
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
	".json": "application/json"
};
var isDesignExportFormat = (v) => v === "pdf" || v === "png";
/** Thrown when a frame changed on disk since the editor read it. */
var DesignConflictError = class extends Error {
	constructor(file) {
		super(`${file} changed on disk since it was opened (probably by the agent). Reloaded the latest version; apply the edit again.`);
		this.name = "DesignConflictError";
	}
};
var join = (...parts) => parts.filter((p) => p && p !== ".").join("/");
var basename = (p) => p.slice(p.lastIndexOf("/") + 1);
var dirname = (p) => p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : ".";
var extname = (p) => {
	const b = basename(p);
	const i = b.lastIndexOf(".");
	return i > 0 ? b.slice(i) : "";
};
var clamp = (n, min, max) => Math.max(min, Math.min(max, n));
async function exists(files, rel) {
	return await files.stat(rel).catch(() => null) !== null;
}
async function isFile(files, rel) {
	const st = await files.stat(rel).catch(() => null);
	return st?.kind === "file" ? st : void 0;
}
async function readBounded(files, rel, max) {
	const st = await isFile(files, rel);
	if (!st) throw new Error(`${rel} is not a regular file`);
	if (st.size > max) throw new Error(`file exceeds maximum size (${max} bytes)`);
	return files.read(rel);
}
async function readHeadUtf8(files, rel, max) {
	const bytes = await files.read(rel);
	return decodeUtf8(bytes.subarray(0, Math.min(bytes.length, max)));
}
/** Reads intrinsic pixel dimensions from PNG, GIF, JPEG, WebP, or SVG bytes without external deps. */
function readImageDimensions(bytes, ext) {
	const lower = ext.toLowerCase();
	const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const ascii = (s, e) => String.fromCharCode(...bytes.subarray(s, e));
	const ok = (width, height) => width > 0 && height > 0 ? {
		width,
		height
	} : void 0;
	if (lower === ".png" && bytes.length >= 24 && bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71) {
		const r = ok(dv.getUint32(16), dv.getUint32(20));
		if (r) return r;
	}
	if (lower === ".gif" && bytes.length >= 10 && ascii(0, 3) === "GIF") {
		const r = ok(dv.getUint16(6, true), dv.getUint16(8, true));
		if (r) return r;
	}
	if ((lower === ".jpg" || lower === ".jpeg") && bytes.length >= 4 && bytes[0] === 255 && bytes[1] === 216) {
		let off = 2;
		while (off + 9 < bytes.length) {
			if (bytes[off] !== 255) {
				off++;
				continue;
			}
			const marker = bytes[off + 1];
			if (marker === 217 || marker === 218) break;
			const len = dv.getUint16(off + 2);
			if (len < 2) break;
			if (marker >= 192 && marker <= 195 || marker >= 197 && marker <= 199 || marker >= 201 && marker <= 203 || marker >= 205 && marker <= 207) {
				const r = ok(dv.getUint16(off + 7), dv.getUint16(off + 5));
				if (r) return r;
			}
			off += 2 + len;
		}
	}
	if (lower === ".webp" && bytes.length >= 30 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") {
		const chunk = ascii(12, 16);
		const u24 = (o) => bytes[o] | bytes[o + 1] << 8 | bytes[o + 2] << 16;
		if (chunk === "VP8X") {
			const r = ok(1 + u24(24), 1 + u24(27));
			if (r) return r;
		} else if (chunk === "VP8 ") {
			const r = ok(dv.getUint16(26, true) & 16383, dv.getUint16(28, true) & 16383);
			if (r) return r;
		} else if (chunk === "VP8L" && bytes.length >= 25) {
			const [b0, b1, b2, b3] = [
				bytes[21],
				bytes[22],
				bytes[23],
				bytes[24]
			];
			const r = ok(1 + ((b1 & 63) << 8 | b0), 1 + ((b3 & 15) << 10 | b2 << 2 | (b1 & 192) >> 6));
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
}
/** Scales natural image dimensions down to a comfortable canvas frame size while preserving aspect ratio. */
function canvasImageSize(natural) {
	if (!natural || natural.width <= 0 || natural.height <= 0) return {
		width: 560,
		height: 420
	};
	const scale = Math.min(1, 760 / Math.max(natural.width, natural.height));
	return {
		width: Math.max(120, Math.round(natural.width * scale)),
		height: Math.max(120, Math.round(natural.height * scale))
	};
}
var presetInfo = (preset) => preset ? DESIGN_PRESETS.find((p) => p.id === preset) : void 0;
async function defaultFrameDimensions(files, wsDir, file, preset) {
	const full = join(wsDir, file);
	if (isDesignHtmlFile(file)) try {
		const meta = extractArtboardMeta(await readHeadUtf8(files, full, 65536));
		if (meta.width && meta.height) {
			const matched = DESIGN_PRESETS.find((p) => p.width === meta.width && p.height === meta.height)?.id;
			return {
				width: meta.width,
				height: meta.height,
				label: meta.label,
				preset: matched ?? preset
			};
		}
		const info = presetInfo(preset);
		if (info?.width && info?.height) return {
			width: info.width,
			height: info.height,
			label: meta.label,
			preset
		};
		return {
			width: 1280,
			height: 900,
			label: meta.label
		};
	} catch {
		const info = presetInfo(preset);
		return {
			width: info?.width ?? 1280,
			height: info?.height ?? 900,
			preset
		};
	}
	try {
		return canvasImageSize(readImageDimensions((await files.read(full)).subarray(0, 65536), extname(file)));
	} catch {
		return {
			width: 560,
			height: 420
		};
	}
}
function humanizeSlug(slug) {
	return slug.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim() || slug;
}
/** Resolves a workspace directory (relative to the designs root), verifying it is a directory. */
async function resolveWorkspaceDir(files, slug) {
	const clean = cleanWorkspaceSlug(slug);
	if (!clean) return void 0;
	return (await files.stat(clean).catch(() => null))?.kind === "directory" ? clean : void 0;
}
var under = (root, rel) => rel ? `${root.replace(/\/$/, "")}/${rel}` : root;
/** Agent-facing location: the path file tools use, plus the same folder's path inside the worker shell. */
var workerPath = (files, rel) => {
	const file = under(files.root, rel);
	const shell = under(files.workerRoot, rel);
	return file === shell ? file : `${file} (shell: ${shell})`;
};
function sameBytes(a, b) {
	if (a.length !== b.length) return false;
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
	return true;
}
/** Reads a workspace manifest and reconciles it with top-level HTML & image files on disk. */
async function readDesignWorkspace(files, slug) {
	const dir = await resolveWorkspaceDir(files, slug);
	if (!dir) return void 0;
	let rawManifest;
	try {
		if (await isFile(files, join(dir, "workspace.json"))) rawManifest = JSON.parse(decodeUtf8(await readBounded(files, join(dir, MANIFEST_FILE), MAX_EDIT)));
	} catch {}
	const manifest = sanitizeWorkspaceManifest(rawManifest, humanizeSlug(dir));
	const kept = [];
	const frameMtimes = {};
	const seen = /* @__PURE__ */ new Set();
	let newestMtime = manifest.updatedAt;
	for (const frame of manifest.frames) {
		const st = await isFile(files, join(dir, frame.file));
		if (!st) continue;
		const mtime = Math.round(st.mtimeMs);
		if (mtime > newestMtime) newestMtime = mtime;
		seen.add(frame.file);
		frameMtimes[frame.file] = mtime;
		if (frame.kind === "html" && !frame.label) try {
			const meta = extractArtboardMeta(await readHeadUtf8(files, join(dir, frame.file), 65536));
			if (meta.label) frame.label = meta.label;
		} catch {}
		kept.push(frame);
	}
	if (!manifest.indexed) {
		const entries = (await files.list(dir).catch(() => [])).sort((a, b) => {
			if (a.name === "index.html") return -1;
			if (b.name === "index.html") return 1;
			return a.name.localeCompare(b.name);
		});
		for (const entry of entries) {
			if (entry.name.startsWith(".") || entry.name === "workspace.json") continue;
			if (entry.mtimeMs > newestMtime) newestMtime = Math.round(entry.mtimeMs);
			if (entry.kind !== "file" || !isDesignHtmlFile(entry.name) || seen.has(entry.name)) continue;
			seen.add(entry.name);
			frameMtimes[entry.name] = Math.round(entry.mtimeMs);
			const pos = nextFramePosition(kept, 80);
			const dims = await defaultFrameDimensions(files, dir, entry.name);
			kept.push({
				file: entry.name,
				kind: "html",
				...dims.label ? { label: dims.label } : {},
				x: pos.x,
				y: pos.y,
				width: dims.width,
				height: dims.height,
				...dims.preset ? { preset: dims.preset } : {}
			});
		}
	}
	return {
		slug: dir,
		name: manifest.name,
		createdAt: manifest.createdAt,
		updatedAt: newestMtime,
		...manifest.indexed ? { indexed: true } : {},
		frames: kept,
		frameMtimes
	};
}
/** Lists all design workspaces, newest first. */
async function listDesignWorkspaces(files) {
	const entries = await files.list().catch(() => []);
	const out = [];
	for (const e of entries) {
		if (e.name.startsWith(".") || e.kind !== "directory") continue;
		const info = await readDesignWorkspace(files, e.name);
		if (info) out.push(info);
	}
	return out.sort((a, b) => b.updatedAt - a.updatedAt || a.slug.localeCompare(b.slug));
}
async function uniqueSlug(files, wanted) {
	const base = slugifyWorkspaceName(wanted);
	if (!await exists(files, base)) return base;
	for (let i = 2; i < 1e3; i++) {
		const cand = `${base}-${i}`;
		if (!await exists(files, cand)) return cand;
	}
	return `${base}-${Date.now().toString(36)}`;
}
async function uniqueFileName(files, wsDir, wanted) {
	const clean = basename(wanted).replace(/[/\\:\0]/g, "-").trim() || "frame.html";
	if (!await exists(files, join(wsDir, clean))) return clean;
	const ext = extname(clean);
	const stem = clean.slice(0, clean.length - ext.length) || "frame";
	for (let i = 2; i < 1e3; i++) {
		const cand = `${stem}-${i}${ext}`;
		if (!await exists(files, join(wsDir, cand))) return cand;
	}
	return `${stem}-${Date.now().toString(36)}${ext}`;
}
var manifestOf = (cur, frames, name = cur.name) => ({
	name,
	createdAt: cur.createdAt,
	updatedAt: Date.now(),
	...cur.indexed ? { indexed: true } : {},
	frames
});
async function writeManifest(files, slug, manifest) {
	const dir = await resolveWorkspaceDir(files, slug);
	if (!dir) throw new Error(`design workspace "${slug}" not found`);
	const clean = sanitizeWorkspaceManifest({
		...manifest,
		updatedAt: Date.now()
	}, humanizeSlug(slug));
	await files.write(join(dir, MANIFEST_FILE), encodeUtf8(`${JSON.stringify(clean, null, 2)}\n`));
	return await readDesignWorkspace(files, slug) ?? {
		slug,
		...clean
	};
}
async function requireWorkspace$1(files, slug) {
	const cur = await readDesignWorkspace(files, slug);
	if (!cur) throw new Error(`design workspace "${slug}" not found`);
	return cur;
}
var presetNoun = (preset, flyer, slide, post, other) => preset === "flyer-a4" || preset === "flyer-letter" ? flyer : preset === "slide" ? slide : preset === "square" || preset === "story" ? post : other;
/** Creates a new design workspace folder, optionally with a starter blank HTML frame. */
async function createDesignWorkspace(files, opts = {}) {
	const preset = opts.preset && opts.preset !== "auto" ? opts.preset : "flyer-a4";
	const name = (opts.name ?? "").trim().slice(0, 120) || presetNoun(preset, "Untitled Flyer", "Untitled Slide", "Untitled Post", "Untitled Design");
	const cleanSlug = opts.slug ? cleanWorkspaceSlug(opts.slug) : void 0;
	const slug = cleanSlug && !await exists(files, cleanSlug) ? cleanSlug : await uniqueSlug(files, opts.slug || name);
	await files.mkdir(slug);
	const frames = [];
	if (opts.blank !== false) {
		await files.write(join(slug, "index.html"), encodeUtf8(blankDesignHtml(name, preset)));
		const info = presetInfo(preset);
		frames.push({
			file: "index.html",
			kind: "html",
			label: name,
			x: 0,
			y: 0,
			width: info?.width ?? 1280,
			height: info?.height ?? 900,
			preset
		});
	}
	const now = Date.now();
	return writeManifest(files, slug, {
		name,
		createdAt: now,
		updatedAt: now,
		frames
	});
}
/** Opens an existing workspace for an agent tool call, or creates a fresh empty one. */
async function ensureDesignWorkspace(files, rawName) {
	const existingSlug = cleanWorkspaceSlug(rawName);
	if (existingSlug) {
		const found = await readDesignWorkspace(files, existingSlug);
		if (found) return found;
	}
	const slug = slugifyWorkspaceName(rawName);
	const bySlug = await readDesignWorkspace(files, slug);
	if (bySlug) return bySlug;
	return createDesignWorkspace(files, {
		name: rawName.trim() || humanizeSlug(slug),
		slug,
		blank: false
	});
}
/** Ensures named HTML or image files inside a workspace are registered as positioned frames. */
async function syncWorkspaceFrames(files, slug, wanted, preset) {
	const cur = await requireWorkspace$1(files, slug);
	const frames = [...cur.frames];
	let changed = false;
	for (const raw of wanted) {
		const clean = cleanDesignFile(raw);
		const kind = clean ? designFrameKind(clean) : void 0;
		if (!clean || !kind || !await isFile(files, join(cur.slug, clean))) continue;
		const existing = frames.find((f) => f.file === clean);
		if (existing) {
			const info = preset && preset !== "auto" && kind === "html" ? presetInfo(preset) : void 0;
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
			...dims.label ? { label: dims.label } : {},
			x: pos.x,
			y: pos.y,
			width: dims.width,
			height: dims.height,
			...dims.preset ? { preset: dims.preset } : {}
		});
		changed = true;
	}
	return changed ? writeManifest(files, cur.slug, manifestOf(cur, frames)) : cur;
}
async function renameDesignWorkspace(files, slug, name) {
	const cur = await requireWorkspace$1(files, slug);
	const trimmed = name.trim().slice(0, 120);
	if (!trimmed) throw new Error("workspace name cannot be empty");
	return writeManifest(files, cur.slug, manifestOf(cur, cur.frames, trimmed));
}
/** Permanently removes a design workspace folder (owner action only). */
async function deleteDesignWorkspace(files, slug) {
	const dir = await resolveWorkspaceDir(files, slug);
	if (dir) await files.remove(dir, { recursive: true });
}
async function updateWorkspaceLayout(files, slug, rawFrames) {
	const cur = await requireWorkspace$1(files, slug);
	if (!Array.isArray(rawFrames)) throw new Error("frames array required");
	const byFile = new Map(cur.frames.map((f) => [f.file, f]));
	const next = [];
	const seen = /* @__PURE__ */ new Set();
	for (const raw of rawFrames) {
		const clean = sanitizeFrameLayout(raw);
		const existing = clean && !seen.has(clean.file) ? byFile.get(clean.file) : void 0;
		if (!clean || !existing) continue;
		seen.add(clean.file);
		next.push({
			...existing,
			x: clean.x,
			y: clean.y,
			width: clean.width,
			height: clean.height,
			...clean.label ? { label: clean.label } : {},
			...clean.preset ? { preset: clean.preset } : {}
		});
	}
	for (const f of cur.frames) if (!seen.has(f.file)) next.push(f);
	return writeManifest(files, cur.slug, manifestOf(cur, next));
}
async function createDesignFrame(files, slug, opts = {}) {
	const cur = await requireWorkspace$1(files, slug);
	const preset = opts.preset && opts.preset !== "auto" ? opts.preset : "flyer-a4";
	const title = (opts.title ?? "").trim().slice(0, 120) || presetNoun(preset, "Untitled Flyer", "Untitled Slide", "Untitled Post", "Untitled Frame");
	const wanted = opts.file ? cleanDesignFile(opts.file) : void 0;
	const file = wanted && !wanted.includes("/") && isDesignHtmlFile(wanted) && !await exists(files, join(cur.slug, wanted)) ? wanted : await uniqueFileName(files, cur.slug, `${presetNoun(preset, "flyer", "slide", "post", "frame")}.html`);
	await files.write(join(cur.slug, file), encodeUtf8(blankDesignHtml(title, preset)), { expected: null });
	const pos = nextFramePosition(cur.frames, 80);
	const info = presetInfo(preset);
	const frame = {
		file,
		kind: "html",
		label: title,
		x: pos.x,
		y: pos.y,
		width: info?.width ?? 1280,
		height: info?.height ?? 900,
		preset
	};
	return {
		workspace: await writeManifest(files, cur.slug, manifestOf(cur, [...cur.frames, frame])),
		frame
	};
}
/**
* Writes edited HTML back to a frame. `expected` is the text the editor based the edit on; when the file on disk
* differs (an agent wrote it meanwhile) the write is refused with DesignConflictError.
*/
async function writeDesignFrame(files, slug, file, text, expected) {
	const dir = await resolveWorkspaceDir(files, slug);
	if (!dir) throw new Error(`design workspace "${slug}" not found`);
	const clean = cleanDesignFile(file);
	if (!clean) throw new Error(`invalid design frame path: ${file}`);
	const bytes = encodeUtf8(text);
	if (bytes.length > 33554432) throw new Error(`file is too large to edit (${bytes.length} bytes, max ${MAX_EDIT})`);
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
async function duplicateDesignFrame(files, slug, file) {
	const cur = await requireWorkspace$1(files, slug);
	const clean = cleanDesignFile(file);
	if (!clean) throw new Error(`invalid frame path: ${file}`);
	if (!await isFile(files, join(cur.slug, clean))) throw new Error(`frame "${clean}" not found`);
	const bytes = await readBounded(files, join(cur.slug, clean), MAX_IMPORT_FILE_BYTES);
	const relDir = dirname(clean);
	const targetDir = relDir === "." ? cur.slug : join(cur.slug, relDir);
	const copyName = await uniqueFileName(files, targetDir, basename(clean));
	const copyRel = relDir === "." ? copyName : `${relDir}/${copyName}`;
	await files.write(join(targetDir, copyName), bytes, { expected: null });
	const existing = cur.frames.find((f) => f.file === clean);
	const pos = existing ? {
		x: Math.round(existing.x + existing.width + 80),
		y: existing.y
	} : nextFramePosition(cur.frames, 80);
	const dims = existing ? {
		width: existing.width,
		height: existing.height,
		preset: existing.preset
	} : await defaultFrameDimensions(files, cur.slug, copyRel);
	const frame = {
		file: copyRel,
		kind: existing?.kind ?? designFrameKind(copyRel) ?? "html",
		label: existing?.label ? `${existing.label} Copy` : void 0,
		x: pos.x,
		y: pos.y,
		width: dims.width,
		height: dims.height,
		...dims.preset ? { preset: dims.preset } : {}
	};
	return {
		workspace: await writeManifest(files, cur.slug, manifestOf(cur, [...cur.frames, frame])),
		frame
	};
}
async function renameDesignFrame(files, slug, file, to) {
	const cur = await requireWorkspace$1(files, slug);
	const fromClean = cleanDesignFile(file);
	const toClean = cleanDesignFile(to);
	if (!fromClean || !toClean) throw new Error("invalid frame file name");
	if (fromClean === toClean) return {
		workspace: cur,
		file: toClean
	};
	if (!await isFile(files, join(cur.slug, fromClean))) throw new Error(`frame "${fromClean}" not found`);
	if (await exists(files, join(cur.slug, toClean))) throw new Error(`"${toClean}" already exists in this workspace`);
	if (dirname(toClean) !== ".") await files.mkdir(join(cur.slug, dirname(toClean)));
	await files.rename(join(cur.slug, fromClean), join(cur.slug, toClean));
	const frames = cur.frames.map((f) => f.file === fromClean ? {
		...f,
		file: toClean
	} : f);
	return {
		workspace: await writeManifest(files, cur.slug, manifestOf(cur, frames)),
		file: toClean
	};
}
async function deleteDesignFrame(files, slug, file) {
	const cur = await requireWorkspace$1(files, slug);
	const clean = cleanDesignFile(file);
	if (!clean) throw new Error(`invalid frame path: ${file}`);
	if (await files.stat(join(cur.slug, clean)).catch(() => null)) await files.remove(join(cur.slug, clean));
	return writeManifest(files, cur.slug, manifestOf(cur, cur.frames.filter((f) => f.file !== clean)));
}
/** Copies one HTML or image file into a workspace (or a new workspace named after the file). */
async function importDesignFile(files, opts) {
	const rawName = basename(opts.name.replace(/\\/g, "/")).replace(/[/\\:\0]/g, "-").trim();
	const kind = designFrameKind(rawName);
	if (!kind) throw new Error(`Cannot load "${rawName}": only HTML files (.html) and images (PNG, JPG, WebP, GIF, SVG, AVIF) are supported.`);
	if (opts.bytes.length > 26214400) throw new Error(`"${rawName}" is too large (${Math.round(opts.bytes.length / 1024 / 1024)} MB; max 25 MB).`);
	let cur = opts.workspace ? await readDesignWorkspace(files, opts.workspace) : void 0;
	if (!cur) cur = await createDesignWorkspace(files, {
		name: rawName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim() || "Imported Design",
		blank: false
	});
	const file = await uniqueFileName(files, cur.slug, rawName);
	await files.write(join(cur.slug, file), opts.bytes, { expected: null });
	const pos = nextFramePosition(cur.frames, 80);
	const dims = kind === "image" ? canvasImageSize(opts.width && opts.height ? {
		width: opts.width,
		height: opts.height
	} : readImageDimensions(opts.bytes, extname(file))) : await defaultFrameDimensions(files, cur.slug, file);
	const { label, preset } = dims;
	const frame = {
		file,
		kind,
		...label ? { label } : {},
		x: pos.x,
		y: pos.y,
		width: dims.width,
		height: dims.height,
		...preset ? { preset } : {}
	};
	return {
		workspace: await writeManifest(files, cur.slug, manifestOf(cur, [...cur.frames, frame])),
		frame
	};
}
/**
* Copies an owner-chosen folder (host dialog token) into a new workspace. The folder must contain `index.html` at its
* root; nothing is copied otherwise. The host enforces 500 files / 100 MB and refuses symlinks.
*/
async function importDesignFolder(host, token, customName) {
	if (!token || typeof token !== "string") throw new Error("A folder is required.");
	const imported = await host.importFiles(token, {
		maxFiles: 500,
		maxBytes: MAX_IMPORT_FOLDER_BYTES
	});
	const entries = imported.map((f) => ({
		rel: f.path.replace(/\\/g, "/").replace(/^\.?\/+/, ""),
		bytes: f.bytes
	})).filter((f) => f.rel && !f.rel.split("/").some((part) => SKIP_FOLDER_ENTRIES.has(part) || part === ".." || part.startsWith(".") && part !== ".well-known"));
	const folderName = folderNameOf(token, imported.map((f) => f.path));
	if (!entries.some((f) => f.rel === "index.html")) throw new Error(`Cannot load "${folderName}": the folder must contain an index.html file at its root.`);
	const displayName = (customName ?? "").trim().slice(0, 120) || folderName;
	const slug = await uniqueSlug(files(host), displayName);
	const fs = files(host);
	await fs.mkdir(slug);
	try {
		for (const f of entries) {
			if (f.rel === "workspace.json") continue;
			if (dirname(f.rel) !== ".") await fs.mkdir(join(slug, dirname(f.rel)));
			await fs.write(join(slug, f.rel), f.bytes);
		}
		const dims = await defaultFrameDimensions(fs, slug, "index.html");
		const now = Date.now();
		return await writeManifest(fs, slug, {
			name: displayName,
			createdAt: now,
			updatedAt: now,
			indexed: true,
			frames: [{
				file: "index.html",
				kind: "html",
				label: dims.label ?? displayName,
				x: 0,
				y: 0,
				width: dims.width,
				height: dims.height,
				...dims.preset ? { preset: dims.preset } : {}
			}]
		});
	} catch (e) {
		await fs.remove(slug, { recursive: true }).catch(() => void 0);
		throw e;
	}
}
var files = (host) => host.files;
/** The chosen folder's display name: the token's last path segment when it is a path, else "Design". */
function folderNameOf(token, paths) {
	const fromToken = token.includes("/") ? basename(token.replace(/\/+$/, "")) : "";
	if (fromToken && !/^[0-9a-f-]{16,}$/i.test(fromToken)) return fromToken;
	const top = paths.find((p) => p.includes("/"))?.split("/")[0];
	return top && paths.every((p) => p.startsWith(`${top}/`)) ? top : "Design";
}
async function readText(fs, rel, max) {
	const st = await isFile(fs, rel);
	if (!st) return void 0;
	const bytes = await fs.read(rel);
	const head = bytes.subarray(0, Math.min(bytes.length, max));
	if (head.subarray(0, 8192).includes(0)) return {
		binary: true,
		truncated: false,
		stat: st
	};
	return {
		text: decodeUtf8(head),
		binary: false,
		truncated: st.size > max,
		stat: st
	};
}
/** Reads an HTML frame and its local relative assets (CSS, images, fonts), bounded by count and bytes. */
async function bundleWorkspaceFrame(fs, slug, rel, opts = {}) {
	const dir = await resolveWorkspaceDir(fs, slug);
	const cleaned = cleanDesignFile(rel);
	if (!dir || !cleaned) return void 0;
	const maxAssets = opts.maxAssets ?? 60;
	const maxTotalBytes = opts.maxTotalBytes ?? 67108864;
	const doc = await readText(fs, join(dir, cleaned), MAX_EDIT);
	if (!doc || doc.binary || doc.text === void 0) return void 0;
	const assets = {};
	const tracked = [`${Math.round(doc.stat.mtimeMs)}:${doc.stat.size}`];
	const queue = collectRelativeAssets(doc.text, cleaned);
	const visited = /* @__PURE__ */ new Set();
	let totalBytes = encodeUtf8(doc.text).length;
	let truncated = doc.truncated;
	while (queue.length && Object.keys(assets).length < maxAssets) {
		const assetRel = queue.shift();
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
			assets[assetRel] = {
				mime,
				data: bytesToBase64(bytes)
			};
			if (ext === ".css") for (const u of extractCssUrls(decodeUtf8(bytes))) {
				const nested = resolveRelativeAsset(assetRel, u);
				if (nested && !visited.has(nested)) queue.push(nested);
			}
		} catch {}
	}
	return {
		file: cleaned,
		html: doc.text,
		assets,
		...truncated ? { truncated: true } : {},
		etag: tracked.join("|")
	};
}
/** Builds a self-contained single-file HTML export with local CSS and image/font assets inlined. */
async function exportWorkspaceFrame(fs, slug, rel) {
	const bundle = await bundleWorkspaceFrame(fs, slug, rel);
	if (!bundle) return void 0;
	const dataUrls = {};
	for (const [assetRel, info] of Object.entries(bundle.assets)) if (!assetRel.toLowerCase().endsWith(".css")) dataUrls[assetRel] = `data:${info.mime};base64,${info.data}`;
	const cssTextByPath = {};
	for (const [assetRel, info] of Object.entries(bundle.assets)) if (assetRel.toLowerCase().endsWith(".css")) cssTextByPath[assetRel] = rewriteCssUrls(decodeUtf8(base64ToBytes(info.data)), assetRel, dataUrls);
	let out = bundle.html;
	out = out.replace(/<link\b([^>]*?)>/gi, (full, attrs) => {
		if (!/rel\s*=\s*["']?stylesheet/i.test(attrs)) return full;
		const hm = /href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(attrs);
		const href = hm?.[1] ?? hm?.[2] ?? hm?.[3];
		const resolved = href ? resolveRelativeAsset(bundle.file, href) : void 0;
		if (!resolved || cssTextByPath[resolved] === void 0) return full;
		return `<style>\n${cssTextByPath[resolved]}\n</style>`;
	});
	out = out.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_m, open, css, close) => `${open}${rewriteCssUrls(css, bundle.file, dataUrls)}${close}`);
	out = out.replace(/(\bstyle\s*=\s*)(?:"([^"]*url\([^"]*)"|'([^']*url\([^']*)')/gi, (_m, prefix, dq, sq) => {
		const q = dq !== void 0 ? "\"" : "'";
		const rewritten = rewriteCssUrls(dq ?? sq ?? "", bundle.file, dataUrls);
		return `${prefix}${q}${q === "\"" ? rewritten.replace(/"/g, "'") : rewritten.replace(/'/g, "\"")}${q}`;
	});
	out = out.replace(/(\b(?:src|poster|xlink:href)\s*=\s*)(["'])([^"']+)\2/gi, (full, prefix, q, raw) => {
		const resolved = resolveRelativeAsset(bundle.file, raw);
		return resolved && dataUrls[resolved] ? `${prefix}${q}${dataUrls[resolved]}${q}` : full;
	});
	return {
		name: basename(bundle.file),
		html: out
	};
}
function exportFileName(file, format) {
	return `${basename(file.replace(/\\/g, "/")).replace(/[\0-\x1f\x7f]/g, "").trim().replace(/\.html?$/i, "").replace(/^\.+$/, "") || "design"}.${format}`;
}
/** Renders an HTML frame to PDF or PNG bytes offline via the host renderer, using its artboard dimensions. */
async function exportWorkspaceFrameFile(host, slug, file, format, opts = {}) {
	const clean = cleanDesignFile(file);
	if (!clean || !isDesignHtmlFile(clean)) return void 0;
	const exported = await exportWorkspaceFrame(host.files, slug, clean);
	if (!exported) return void 0;
	const frame = (await readDesignWorkspace(host.files, slug))?.frames.find((f) => f.file === clean);
	const meta = extractArtboardMeta(exported.html.slice(0, 65536));
	const width = clamp(Math.round(opts.width && opts.width > 0 ? opts.width : frame?.width ?? meta.width ?? 1280), 64, 1e4);
	const height = clamp(Math.round(opts.height && opts.height > 0 ? opts.height : frame?.height ?? meta.height ?? 900), 64, 1e4);
	const scale = clamp(Number(opts.scale) || 2, 1, 4);
	const bytes = await host.render({
		html: exported.html,
		format,
		width,
		height,
		scale
	});
	if (bytes.length > MAX_EXPORT_BYTES) throw new Error(`exported ${format.toUpperCase()} is too large (${Math.round(bytes.length / 1048576)} MB)`);
	return {
		bytes,
		mime: format === "pdf" ? "application/pdf" : "image/png",
		name: exportFileName(clean, format)
	};
}
/** Writes an exported PDF or PNG into `<workspace>/exports/<name>`. */
async function saveWorkspaceExport(fs, slug, file, format, bytes) {
	const dir = await resolveWorkspaceDir(fs, slug);
	if (!dir) throw new Error("no such design workspace");
	const name = exportFileName(file, format);
	await fs.mkdir(join(dir, "exports"));
	await fs.write(join(dir, "exports", name), bytes);
	return {
		relativePath: join(dir, "exports", name),
		name
	};
}
/** Reads an image asset inside a workspace. */
async function readWorkspaceAsset(fs, slug, file) {
	const dir = await resolveWorkspaceDir(fs, slug);
	const clean = cleanDesignFile(file);
	if (!dir || !clean || !isDesignImageFile(clean)) return void 0;
	const mime = ASSET_MIME[extname(clean).toLowerCase()];
	if (!mime) return void 0;
	const st = await isFile(fs, join(dir, clean));
	if (!st || st.size > 26214400) return void 0;
	return {
		mime,
		data: bytesToBase64(await fs.read(join(dir, clean)))
	};
}
// src/domain/tool.ts
var DESIGN_TOOL_DESCRIPTION = "Open, inspect, or export artboards in the interactive Design pane (the task's designs folder, /<workspace>/ inside it). Each workspace is a folder containing HTML artboards and/or reference image frames displayed side-by-side on one infinite canvas. Write HTML/CSS files (using :root CSS variables for theme tokens and optional <meta name=\"pine-artboard\" content=\"WxH\" data-label=\"Name\">) or images into a workspace folder, then call design with action \"open\" (passing workspace and optional file/files) to show them side by side. Call action \"list\" to see existing workspaces and your exact designs directory path. Call action \"status\" to read the open workspace, frames, currently selected element (selector, lines, HTML, styles), and pinned annotations. Call action \"export\" (with format \"pdf\" or \"png\" and optional workspace/file/scale) to render an HTML artboard offline into exports/<name>.pdf or exports/<name>.png inside the workspace. Call action \"clear_pins\" after applying annotations. A read-only worker can use \"list\", \"status\" and \"export\" (the export is then saved as a task artifact); \"open\", \"clear_pins\" and \"close\" need write access.";
var DESIGN_TOOL_PARAMETERS = {
	type: "object",
	additionalProperties: false,
	required: ["action"],
	properties: {
		action: {
			type: "string",
			enum: [
				"open",
				"status",
				"list",
				"export",
				"clear_pins",
				"close"
			],
			description: "\"open\", \"status\", \"list\", \"export\", \"clear_pins\", or \"close\""
		},
		workspace: {
			type: "string",
			description: "Workspace slug or name inside your designs folder (for \"open\" or \"export\"), e.g. \"gnosis-flyer\". Omit to use the currently open workspace."
		},
		file: {
			type: "string",
			description: "Relative path of an HTML or image frame inside the workspace to focus/add/export, e.g. \"index.html\", \"landscape.html\", or \"mood-1.png\""
		},
		files: {
			type: "array",
			items: { type: "string" },
			description: "Relative paths of multiple HTML or image frames inside the workspace to register and display side by side (for \"open\")"
		},
		preset: {
			type: "string",
			enum: DESIGN_PRESETS.map((p) => p.id),
			description: "Viewport or print format preset for the focused frame"
		},
		format: {
			type: "string",
			enum: ["pdf", "png"],
			description: "Output format for \"export\": \"pdf\" or \"png\""
		},
		scale: {
			type: "number",
			minimum: 1,
			maximum: 4,
			description: "Pixel scale factor for PNG \"export\" (1–4, default 2)"
		},
		ids: {
			type: "array",
			items: { type: "string" },
			description: "Pin IDs to clear (for \"clear_pins\"); leave out to clear all pins"
		}
	}
};
var posixBase = (p) => p.slice(p.lastIndexOf("/") + 1);
async function listAction(host) {
	const root = workerPath(host.files);
	const workspaces = await listDesignWorkspaces(host.files);
	if (!workspaces.length) return `No design workspaces yet.\nDesigns folder: ${root}\nCreate a workspace by calling design with action "open" and a workspace name (e.g. "my-flyer"), or write HTML/image files into ${workerPath(host.files, "<workspace-slug>")} and call design with action "open".`;
	const lines = [
		`Designs folder: ${root}`,
		"",
		"Workspaces:"
	];
	for (const ws of workspaces) {
		const frames = ws.frames.length ? ws.frames.map((f) => `${f.file} (${f.kind}, ${f.width}×${f.height})`).join(", ") : "no frames yet";
		lines.push(`- ${ws.slug} ("${ws.name}") — ${workerPath(host.files, ws.slug)} — ${frames}`);
	}
	return lines.join("\n");
}
async function exportAction(host, p) {
	if (!isDesignExportFormat(p.format)) throw new Error("format must be \"pdf\" or \"png\"");
	const cur = await designOf(host);
	const wsSlug = typeof p.workspace === "string" && p.workspace.trim() ? p.workspace.trim() : cur.workspace;
	if (!wsSlug) throw new Error("workspace is required when no design workspace is open");
	const ws = await readDesignWorkspace(host.files, wsSlug);
	if (!ws) throw new Error(`no such design workspace: ${wsSlug}`);
	const targetFile = p.file ? cleanDesignFile(p.file) : cur.workspace === ws.slug && cur.activeFile ? cur.activeFile : ws.frames.find((f) => f.kind === "html")?.file;
	if (!targetFile) throw new Error(`no HTML frame found in workspace "${ws.slug}"`);
	const rendered = await exportWorkspaceFrameFile(host, ws.slug, targetFile, p.format, { scale: typeof p.scale === "number" ? p.scale : void 0 });
	if (!rendered) throw new Error(`HTML design file not found: ${targetFile}`);
	if (!host.canWrite) {
		const artifact = await host.artifacts.save({
			name: rendered.name,
			bytes: rendered.bytes
		});
		return `Exported ${targetFile} as ${p.format.toUpperCase()} (${rendered.bytes.length} bytes) to ${artifact.path} (shell: ${artifact.workerPath})`;
	}
	const saved = await saveWorkspaceExport(host.files, ws.slug, targetFile, p.format, rendered.bytes);
	return `Exported ${targetFile} as ${p.format.toUpperCase()} (${rendered.bytes.length} bytes) to ${workerPath(host.files, saved.relativePath)}`;
}
async function clearPinsAction(host, ids) {
	const cur = await designOf(host);
	const wanted = Array.isArray(ids) && ids.length ? new Set(ids) : void 0;
	const nextPins = wanted ? cur.pins.filter((pin) => !wanted.has(pin.id)) : [];
	const cleared = cur.pins.length - nextPins.length;
	await setDesign(host, { pins: nextPins }, "agent");
	return cleared ? `Cleared ${cleared} pinned annotation${cleared === 1 ? "" : "s"}.` : "No matching pins to clear.";
}
function wantedFilesOf(p) {
	const wanted = [];
	for (const f of Array.isArray(p.files) ? p.files : []) {
		const clean = cleanDesignFile(f);
		if (!clean) throw new Error(`invalid design frame path: ${f}`);
		wanted.push(clean);
	}
	const active = p.file ? cleanDesignFile(p.file) : void 0;
	if (p.file && !active) throw new Error(`invalid design frame path: ${p.file}`);
	if (active && !wanted.includes(active)) wanted.unshift(active);
	return {
		wanted,
		active
	};
}
async function resolveOpenWorkspace(host, p, wanted, active) {
	const named = typeof p.workspace === "string" && p.workspace.trim() ? p.workspace.trim() : void 0;
	if (named) return {
		name: named,
		active
	};
	const cur = await designOf(host);
	if (cur.workspace && await readDesignWorkspace(host.files, cur.workspace)) return {
		name: cur.workspace,
		active
	};
	if (wanted.length) {
		const first = wanted[0];
		const slash = first.indexOf("/");
		if (slash > 0 && await readDesignWorkspace(host.files, first.slice(0, slash))) {
			const ws = first.slice(0, slash);
			for (let i = 0; i < wanted.length; i++) if (wanted[i].startsWith(`${ws}/`)) wanted[i] = wanted[i].slice(ws.length + 1);
			return {
				name: ws,
				active: active?.startsWith(`${ws}/`) ? active.slice(ws.length + 1) : active
			};
		}
		return {
			name: slugifyWorkspaceName(posixBase(first)),
			active
		};
	}
	return {
		name: (await listDesignWorkspaces(host.files))[0]?.slug ?? "design",
		active
	};
}
async function openAction(host, p) {
	const { wanted, active: rawActive } = wantedFilesOf(p);
	const { name, active } = await resolveOpenWorkspace(host, p, wanted, rawActive);
	const preset = p.preset && isDesignPreset(p.preset) ? p.preset : void 0;
	const ensured = await ensureDesignWorkspace(host.files, name);
	const synced = wanted.length ? await syncWorkspaceFrames(host.files, ensured.slug, wanted, preset) : await readDesignWorkspace(host.files, ensured.slug) ?? ensured;
	const wsDir = workerPath(host.files, synced.slug);
	const allFrameFiles = synced.frames.map((f) => f.file);
	const activeFile = (active && allFrameFiles.includes(active) ? active : void 0) ?? active ?? allFrameFiles[0];
	const missing = [];
	for (const f of wanted) if (!await host.files.stat(`${synced.slug}/${f}`).catch(() => null)) missing.push(f);
	const next = await setDesign(host, {
		open: true,
		workspace: synced.slug,
		files: allFrameFiles.length ? allFrameFiles : wanted,
		...activeFile ? { activeFile } : { activeFile: null },
		...preset ? { preset } : {}
	}, "agent");
	const framesDesc = synced.frames.length ? `Frames on canvas (${synced.frames.length}): ${synced.frames.map((f) => `${f.file} [${f.kind} ${f.width}×${f.height}]`).join(", ")}.` : `Workspace folder is empty — write HTML or image files into ${wsDir} and call design open again.`;
	const warn = missing.length ? `\nNote: not found on disk yet in ${wsDir}: ${missing.join(", ")}` : "";
	return `Opened Design workspace "${synced.name}" (${synced.slug}) at ${wsDir}${next.activeFile ? `, focused on ${next.activeFile}` : ""}.\n${framesDesc}${warn}`;
}
var MUTATING = /* @__PURE__ */ new Set([
	"open",
	"clear_pins",
	"close"
]);
/** Executes the agent `design` tool. Works whether or not the Design view is mounted. */
async function runDesignTool(host, p) {
	if (MUTATING.has(p.action) && !host.canWrite) throw new Error(`design "${p.action}" changes the task's designs, and this worker is read-only here. Use "list", "status" or "export" instead.`);
	switch (p.action) {
		case "list": return listAction(host);
		case "status": {
			const cur = await designOf(host);
			const dir = cur.workspace ? await resolveWorkspaceDir(host.files, cur.workspace) : void 0;
			return formatDesignStatus(cur, dir ? workerPath(host.files, dir) : void 0);
		}
		case "close":
			await setDesign(host, { open: false }, "agent");
			return "Design pane closed.";
		case "clear_pins": return clearPinsAction(host, p.ids);
		case "export": return exportAction(host, p);
		case "open": return openAction(host, p);
		default: throw new Error(`unknown design action: ${String(p.action)}`);
	}
}
// src/domain/provider.ts
var instructions = `Designer gives this task a Design canvas (a port of Pine Design). Designs live in the task's designs folder; call the design tool with action "list" for its exact path. Each workspace is a folder of HTML artboards and reference images with a workspace.json layout. Write self-contained HTML/CSS (local relative assets only; remote scripts are blocked), declare size with <meta name="pine-artboard" content="WxH" data-label="Name">, keep theme values in :root CSS variables, then call design "open". Read the owner's selection and pinned notes with design "status", apply them in source, and call "clear_pins" afterwards.`;
var str = (v, what) => {
	if (typeof v !== "string" || !v) throw new Error(`${what} is required`);
	return v;
};
var preset = (v) => isDesignPreset(v) ? v : void 0;
var changed = (host, what, workspace) => host.emit("design.workspace", {
	what,
	workspace
});
async function requireWorkspace(host, slug) {
	const ws = await readDesignWorkspace(host.files, slug);
	if (!ws) throw new Error(`design workspace "${slug}" not found`);
	return ws;
}
/** Maestro renders the whole Design workspace with its host Designer specialist, which calls the RPC methods below. */
var DESIGN_SURFACE = {
	version: 1,
	root: "designer",
	elements: { designer: {
		type: "Designer",
		props: { protocol: 1 }
	} }
};
var runtime = {
	ui: { render: () => DESIGN_SURFACE },
	rpc: {
		"design.get": (_p, host) => designOf(host),
		"design.set": (p, host) => setDesign(host, p, "owner"),
		workspaces: async (_p, host) => ({
			root: workerPath(host.files),
			workspaces: await listDesignWorkspaces(host.files)
		}),
		workspace: async (p, host) => ({ workspace: await requireWorkspace(host, str(p?.name, "workspace")) }),
		"workspace.create": async (p, host) => {
			const workspace = await createDesignWorkspace(host.files, {
				name: p?.name,
				slug: p?.slug,
				preset: preset(p?.preset),
				blank: p?.blank
			});
			changed(host, "create", workspace.slug);
			return { workspace };
		},
		"workspace.rename": async (p, host) => {
			const workspace = await renameDesignWorkspace(host.files, str(p?.workspace, "workspace"), str(p?.name, "name"));
			changed(host, "rename", workspace.slug);
			return { workspace };
		},
		"workspace.delete": async (p, host) => {
			await deleteDesignWorkspace(host.files, str(p?.workspace, "workspace"));
			changed(host, "delete", p.workspace);
			return { ok: true };
		},
		"workspace.layout": async (p, host) => ({ workspace: await updateWorkspaceLayout(host.files, str(p?.workspace, "workspace"), p?.frames) }),
		"frame.create": async (p, host) => {
			const out = await createDesignFrame(host.files, str(p?.workspace, "workspace"), {
				title: p.title,
				preset: preset(p.preset),
				file: p.file
			});
			changed(host, "frame", out.workspace.slug);
			return out;
		},
		"frame.write": async (p, host) => {
			if (typeof p?.text !== "string") throw new Error("text is required");
			return writeDesignFrame(host.files, str(p.workspace, "workspace"), str(p.file, "file"), p.text, typeof p.expected === "string" ? p.expected : void 0);
		},
		"frame.duplicate": async (p, host) => duplicateDesignFrame(host.files, str(p?.workspace, "workspace"), str(p?.file, "file")),
		"frame.rename": async (p, host) => renameDesignFrame(host.files, str(p?.workspace, "workspace"), str(p?.file, "file"), str(p?.to, "to")),
		"frame.delete": async (p, host) => ({ workspace: await deleteDesignFrame(host.files, str(p?.workspace, "workspace"), str(p?.file, "file")) }),
		importFile: async (p, host) => {
			const bytes = p?.encoding === "base64" ? base64ToBytes(str(p.data, "data")) : encodeUtf8(typeof p?.data === "string" ? p.data : "");
			const out = await importDesignFile(host.files, {
				workspace: p.workspace,
				name: str(p.name, "name"),
				bytes,
				width: p.width,
				height: p.height
			});
			changed(host, "import", out.workspace.slug);
			return out;
		},
		importFolder: async (p, host) => {
			const workspace = await importDesignFolder(host, str(p?.token, "folder"), p?.name);
			changed(host, "import", workspace.slug);
			return { workspace };
		},
		bundle: async (p, host) => {
			const b = await bundleWorkspaceFrame(host.files, str(p?.workspace, "workspace"), str(p?.file, "file"));
			if (!b) throw new Error(`HTML design file not found: ${p.file}`);
			return p.etag && b.etag === p.etag ? {
				unchanged: true,
				etag: b.etag
			} : b;
		},
		asset: async (p, host) => {
			const a = await readWorkspaceAsset(host.files, str(p?.workspace, "workspace"), str(p?.file, "file"));
			if (!a) throw new Error(`image not found: ${p.file}`);
			return a;
		},
		exportHtml: async (p, host) => {
			const out = await exportWorkspaceFrame(host.files, str(p?.workspace, "workspace"), str(p?.file, "file"));
			if (!out) throw new Error(`HTML design file not found: ${p.file}`);
			return out;
		},
		exportFile: async (p, host) => {
			if (!isDesignExportFormat(p?.format)) throw new Error("format must be \"pdf\" or \"png\"");
			const out = await exportWorkspaceFrameFile(host, str(p.workspace, "workspace"), str(p.file, "file"), p.format, p);
			if (!out) throw new Error(`HTML design file not found: ${p.file}`);
			return {
				mime: out.mime,
				name: out.name,
				base64: bytesToBase64(out.bytes)
			};
		}
	},
	async contextNote(host) {
		const state = await designOf(host);
		const dir = state.workspace ? await resolveWorkspaceDir(host.files, state.workspace) : void 0;
		return formatDesignNote(state, dir ? workerPath(host.files, dir) : void 0) ?? null;
	},
	async formatPins(pins, host) {
		const ctx = await host.context.get();
		const design = pins.map(fromExtensionPin).filter((p) => p !== void 0);
		return formatDesignPinsForPrompt(design, design.length ? void 0 : contextToDesign(ctx).selection);
	}
};
var tools = [{
	name: "design",
	description: DESIGN_TOOL_DESCRIPTION,
	permission: "read",
	readOnly: true,
	parameters: DESIGN_TOOL_PARAMETERS,
	execute: async (input, host) => runDesignTool(host.extension, input)
}];
export { EMPTY_DESIGN, instructions, runtime, tools };
