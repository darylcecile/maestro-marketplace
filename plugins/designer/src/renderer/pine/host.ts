// The single Maestro transport adapter behind Pine's renderer `api`, `media`, `bridge`, `model` and `text` modules.
// Everything the ported UI needs from its host goes through the ExtensionRendererContext bound in `bindHost`.
import type { DesignFrameLayout, DesignPreset, DesignState, DesignWorkspaceInfo } from "../../core/design.ts";
import type { ExtensionRendererContext } from "../../host/extensions.ts";
import { bytesToBase64, encodeUtf8 } from "../../domain/bytes.ts";

let ctx: ExtensionRendererContext | undefined;

export function bindHost(next: ExtensionRendererContext): void {
	ctx = next;
}

export function host(): ExtensionRendererContext {
	if (!ctx) throw new Error("Designer renderer is not mounted");
	return ctx;
}

const rpc = <T>(method: string, params?: unknown) => host().rpc<T>(method, params);

/** Per-file write queue: each save's preimage is the previous save's text, so saves for one file must not overlap. */
const writes = new Map<string, Promise<unknown>>();
function serialized<T>(key: string, run: () => Promise<T>): Promise<T> {
	const prev = writes.get(key) ?? Promise.resolve();
	const next = prev.catch(() => undefined).then(run);
	writes.set(key, next);
	void next.finally(() => writes.get(key) === next && writes.delete(key)).catch(() => undefined);
	return next;
}

type BundleResult = { file: string; html: string; assets: Record<string, { mime: string; data: string }>; truncated?: boolean; etag?: string };

/** Pine `api` (desktop/src/api.ts 1047–1097). `agent` is the task id; the host scopes every call to the task. */
export const api = {
	design: (_agent: string, _session?: string) => rpc<DesignState>("design.get"),
	setDesign: (_agent: string, _session: string, patch: unknown) => rpc<DesignState>("design.set", patch),
	designWorkspaces: (_agent: string) => rpc<{ root: string; workspaces: DesignWorkspaceInfo[] }>("workspaces"),
	designWorkspace: (_agent: string, workspace: string) => rpc<{ workspace: DesignWorkspaceInfo }>("workspace", { name: workspace }),
	createDesignWorkspace: (_agent: string, body: { name?: string; slug?: string; preset?: DesignPreset; blank?: boolean }) => rpc<{ workspace: DesignWorkspaceInfo }>("workspace.create", body),
	renameDesignWorkspace: (_agent: string, workspace: string, name: string) => rpc<{ workspace: DesignWorkspaceInfo }>("workspace.rename", { workspace, name }),
	deleteDesignWorkspace: (_agent: string, workspace: string) => rpc<{ ok: boolean }>("workspace.delete", { workspace }),
	updateDesignLayout: (_agent: string, workspace: string, frames: DesignFrameLayout[]) => rpc<{ workspace: DesignWorkspaceInfo }>("workspace.layout", { workspace, frames }),
	createDesignFrame: (_agent: string, body: { workspace: string; title?: string; preset?: DesignPreset; file?: string }) => rpc<{ workspace: DesignWorkspaceInfo; frame: DesignFrameLayout }>("frame.create", body),
	/** `expected` is the text the edit was based on; the host refuses the write when the file changed since. */
	writeDesignFrame: (_agent: string, workspace: string, file: string, text: string, expected?: string) =>
		serialized(`${workspace}\0${file}`, () => rpc<{ size: number }>("frame.write", { workspace, file, text, expected })),
	duplicateDesignFrame: (_agent: string, workspace: string, file: string) => rpc<{ workspace: DesignWorkspaceInfo; frame: DesignFrameLayout }>("frame.duplicate", { workspace, file }),
	renameDesignFrame: (_agent: string, workspace: string, file: string, to: string) => rpc<{ workspace: DesignWorkspaceInfo; file: string }>("frame.rename", { workspace, file, to }),
	deleteDesignFrame: (_agent: string, workspace: string, file: string) => rpc<{ workspace: DesignWorkspaceInfo }>("frame.delete", { workspace, file }),
	importDesignFile: (_agent: string, body: { workspace?: string; name: string; data: string; encoding: "utf8" | "base64"; width?: number; height?: number }) =>
		rpc<{ workspace: DesignWorkspaceInfo; frame: DesignFrameLayout }>("importFile", body),
	/** `token` is the scoped folder grant returned by the owner's folder dialog. */
	importDesignFolder: (_agent: string, token: string, name?: string) => rpc<{ workspace: DesignWorkspaceInfo }>("importFolder", { token, ...(name ? { name } : {}) }),
	designBundle: (_agent: string, workspace: string, file: string) => rpc<BundleResult>("bundle", { workspace, file }),
	designBundleIfChanged: (_agent: string, workspace: string, file: string, etag?: string) =>
		rpc<{ unchanged: true; etag: string } | ({ unchanged?: false } & BundleResult)>("bundle", { workspace, file, ...(etag ? { etag } : {}) }),
	designExport: (_agent: string, workspace: string, file: string) => rpc<{ name: string; html: string }>("exportHtml", { workspace, file }),
	designExportFile: (_agent: string, body: { workspace: string; file: string; format: "pdf" | "png"; width?: number; height?: number; scale?: number }) =>
		rpc<{ mime: string; name: string; base64: string }>("exportFile", body),
};

/** Pine `media.designAsset`: a key resolved to an object URL by `useDesignAssetUrl`. */
export const media = {
	designAsset: (_agent: string, workspace: string, file: string, v?: number) => JSON.stringify([workspace, file, v ?? 0]),
};

/** Pine `bridge.download`: saving export bytes goes through the host's save dialog. */
export const bridge = {
	download: async (_route: string, body: { workspace: string; file: string; format: "pdf" | "png"; scale?: number }, suggestedName: string): Promise<string | null> => {
		const res = await api.designExportFile("", body);
		const saved = await host().saveFile({ name: suggestedName || res.name, mime: res.mime, base64: res.base64 });
		return saved ? suggestedName || res.name : null;
	},
	saveText: (name: string, mime: string, text: string): Promise<boolean> => host().saveFile({ name, mime, base64: bytesToBase64(encodeUtf8(text)) }),
};

/** URL of the packaged sandboxed artboard document (`frames[].id = "artboard"` in plugin.json). */
export const frameUrl = (): string => host().frameUrl("artboard");

export function errText(e: unknown): string {
	return e instanceof Error ? e.message : typeof e === "string" ? e : String(e);
}
