// Maestro adapter for Pine's per-conversation DesignState (pmndre/pine @ 097a20a7, src/agents.ts designOf/setDesign).
// Copyright (c) 2026 Paul Henschel (Pine parts). MIT License; full notice in LICENSE-PINE at the package root.
// View state (open/workspace/files/activeFile/preset) lives in task-scoped host.state; selection and pins live in the
// host's shared extension context so composer chips, send and other surfaces see them. Pine pin `id` maps to `pinId`,
// and canvas files are qualified with their workspace there.
import { type DesignPin, type DesignSelection, type DesignState, EMPTY_DESIGN, sanitizeDesignState, sanitizePin, sanitizeSelection } from "../core/design.ts";
import type { ExtensionContext, ExtensionHost, ExtensionPin, ExtensionSelection } from "../host/extensions.ts";

const VIEW_KEY = "design";

type ViewState = Omit<DesignState, "selection" | "pins">;

// A canvas file travels through the host context as its path relative to the designs root (`<workspace>/<file>`):
// workspaces are top-level folders there, so the first segment is always the workspace. Browser URLs pass unchanged.
const qualify = <T extends { file: string; workspace?: string }>({ workspace, ...rest }: T) =>
	({ ...rest, file: workspace ? `${workspace}/${rest.file}` : rest.file }) as Omit<T, "workspace">;

function unqualify<T extends { file: string; source?: string }>(t: T): T & { workspace?: string } {
	if (t.source === "browser" || /^https?:/i.test(t.file)) return t;
	const slash = t.file.indexOf("/");
	return slash > 0 ? { ...t, workspace: t.file.slice(0, slash), file: t.file.slice(slash + 1) } : t;
}

export function toExtensionSelection(s: DesignSelection): ExtensionSelection {
	return { ...qualify(s), source: s.source === "browser" ? "browser" : "canvas" };
}

export function toExtensionPin(p: DesignPin): ExtensionPin {
	const { id, ...rest } = p;
	return { ...qualify(rest), source: p.source === "browser" ? "browser" : "canvas", pinId: id };
}

export function fromExtensionSelection(s: ExtensionSelection | null | undefined): DesignSelection | undefined {
	return s ? sanitizeSelection(unqualify(s)) : undefined;
}

export function fromExtensionPin(p: ExtensionPin): DesignPin | undefined {
	return sanitizePin(unqualify({ ...p, id: p.pinId }));
}

export function contextToDesign(ctx: ExtensionContext): Pick<DesignState, "selection" | "pins"> {
	const selection = fromExtensionSelection(ctx.selection);
	return { ...(selection ? { selection } : {}), pins: ctx.pins.map(fromExtensionPin).filter((p): p is DesignPin => Boolean(p)) };
}

/** Pine `designOf`: the task's merged Design state. */
export async function designOf(host: ExtensionHost): Promise<DesignState> {
	const [view, ctx] = await Promise.all([host.state.get<ViewState>(VIEW_KEY), host.context.get()]);
	const base = sanitizeDesignState(view ?? EMPTY_DESIGN, { ...EMPTY_DESIGN, files: [], pins: [] });
	return { ...base, ...contextToDesign(ctx), pins: contextToDesign(ctx).pins };
}

/** Pine `setDesign`: applies a sanitized patch, persists both halves and emits `design.changed`. */
export async function setDesign(host: ExtensionHost, patch: unknown, source: "owner" | "agent"): Promise<DesignState> {
	const cur = await designOf(host);
	const next = sanitizeDesignState(patch, cur);
	const { selection, pins, ...view } = next;
	const r = (patch ?? {}) as Record<string, unknown>;
	await host.state.set(VIEW_KEY, view);
	if ("selection" in r || "pins" in r) {
		const ctx = await host.context.get();
		await host.context.set({
			...ctx,
			selection: selection ? toExtensionSelection(selection) : null,
			pins: pins.map(toExtensionPin),
		});
	}
	host.emit("design.changed", { source, state: next });
	if (source === "agent" && "open" in r && typeof r.open === "boolean" && r.open !== cur.open) await (r.open ? host.view.open() : host.view.close());
	return next;
}
