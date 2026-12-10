// Maestro replacement for the parts of Pine's renderer model (pmndre/pine @ 097a20a7, desktop/src/model.ts) that the
// Design pane uses: Model/DISK change signals, the conversation Tab's design fields, and store actions
// (updateDesign/openDesign/pins/focus/flash/pick/chooseFolder/submit).
// Copyright (c) 2026 Paul Henschel (Pine parts). MIT License; full notice in LICENSE-PINE at the package root.
import { type DesignPin, type DesignSelection, type DesignState, EMPTY_DESIGN, sanitizeDesignState } from "../../core/design.ts";
import { api, host } from "./host.ts";

export class Model {
	v = 0;
	private listeners = new Set<() => void>();
	subscribe = (fn: () => void) => {
		this.listeners.add(fn);
		return () => void this.listeners.delete(fn);
	};
	version = () => this.v;
	touch(): void {
		this.v++;
		for (const fn of this.listeners) fn();
	}
}

/** Says that a file on disk may have changed (an agent or tool wrote it, the window regained focus). */
export const DISK = new Model();

/** The task's Design pane state, shaped like the fields of Pine's conversation Tab that Design reads. */
export class Tab extends Model {
	readonly kind = "chat" as const;
	/** Task id; the host scopes every request to it. Named `agent` to keep Pine's call sites. */
	agent: string;
	session = "";
	design: DesignState = { ...EMPTY_DESIGN, files: [], pins: [] };
	designFocus?: { file: string; nodeId?: string; workspace?: string; seq: number };
	designAgentTick = 0;
	codeTick = 0;
	constructor(taskId: string) {
		super();
		this.agent = taskId;
	}
}

type DesignPatch = Omit<Partial<DesignState>, "workspace" | "activeFile" | "preset" | "selection"> & {
	workspace?: string | null;
	activeFile?: string | null;
	preset?: DesignState["preset"] | null;
	selection?: DesignSelection | null;
};

function sameDesignContent(a: DesignState, b: DesignState): boolean {
	if (a === b) return true;
	if (a.open !== b.open || a.workspace !== b.workspace || a.activeFile !== b.activeFile || a.preset !== b.preset) return false;
	if (a.files.length !== b.files.length || a.pins.length !== b.pins.length) return false;
	if (a.files.some((f, i) => f !== b.files[i]) || a.pins.some((p, i) => p.id !== b.pins[i].id || p.note !== b.pins[i].note)) return false;
	return JSON.stringify(a.selection ?? null) === JSON.stringify(b.selection ?? null);
}

export const store = {
	flash(text: string, tone: "good" | "bad" | "warn" | "muted" = "muted", ms?: number): void {
		host().flash(text, tone, ms);
	},

	/** Pine's free-text picker, used for rename prompts. */
	async pick(o: { title: string; placeholder?: string; initial?: string; items?: unknown[]; free?: boolean; selected?: number }): Promise<string | null> {
		return host().prompt({ title: o.title, value: o.initial ?? "", ok: "Rename" });
	},

	/** Returns a scoped folder token from the owner's native folder dialog. */
	chooseFolder(title: string): Promise<string | null> {
		return host().chooseFolder(title);
	},

	async refreshDesign(tab: Tab): Promise<void> {
		const state = await api.design(tab.agent).catch(() => undefined);
		if (!state) return;
		const clean = sanitizeDesignState(state, EMPTY_DESIGN);
		if (sameDesignContent(tab.design, clean)) return;
		tab.design = clean;
		tab.touch();
	},

	async updateDesign(tab: Tab, patch: DesignPatch): Promise<void> {
		const sel = patch.selection;
		if (sel && sel.source !== "browser" && !sel.workspace) {
			const workspace = patch.workspace ?? tab.design.workspace;
			if (workspace) patch = { ...patch, selection: { ...sel, workspace } };
		}
		tab.design = sanitizeDesignState(patch, tab.design);
		tab.touch();
		try {
			const saved = await api.setDesign(tab.agent, tab.session, patch);
			const clean = sanitizeDesignState(saved, EMPTY_DESIGN);
			if (!sameDesignContent(tab.design, clean)) {
				tab.design = clean;
				tab.touch();
			}
		} catch (e) {
			this.flash(`Could not update Design: ${e instanceof Error ? e.message : String(e)}`, "bad");
			await this.refreshDesign(tab);
		}
	},

	async openDesign(tab: Tab, workspace?: string, file?: string): Promise<void> {
		const patch: DesignPatch = { open: true };
		if (workspace) {
			if (workspace !== tab.design.workspace) {
				patch.workspace = workspace;
				patch.selection = null;
				patch.activeFile = file ?? null;
				patch.files = file ? [file] : [];
			} else if (file) {
				if (file !== tab.design.activeFile) patch.selection = null;
				patch.activeFile = file;
				patch.files = [file, ...tab.design.files.filter((f) => f !== file)];
			}
		} else if (file) {
			if (file !== tab.design.activeFile) patch.selection = null;
			patch.activeFile = file;
			patch.files = [file, ...tab.design.files.filter((f) => f !== file)];
		}
		await this.updateDesign(tab, patch);
	},

	async addDesignPin(tab: Tab, pin: Omit<DesignPin, "id" | "at">): Promise<void> {
		const workspace = pin.workspace ?? (pin.source !== "browser" ? tab.design.workspace : undefined);
		const full: DesignPin = { ...pin, ...(workspace ? { workspace } : {}), id: `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: Date.now() };
		await this.updateDesign(tab, { pins: [...tab.design.pins, full] });
	},

	async removeDesignPin(tab: Tab, id: string): Promise<void> {
		await this.updateDesign(tab, { pins: tab.design.pins.filter((p) => p.id !== id) });
	},

	async clearDesignPins(tab: Tab): Promise<void> {
		if (!tab.design.pins.length) return;
		await this.updateDesign(tab, { pins: [] });
	},

	/** Reveals a pin or selection; one from another (or a closed) workspace opens that workspace first. */
	focusDesignElement(tab: Tab, file: string, nodeId?: string, workspace?: string): void {
		const seq = (tab.designFocus?.seq ?? 0) + 1;
		tab.designFocus = { file, nodeId, ...(workspace ? { workspace } : {}), seq };
		tab.touch();
		if (workspace && workspace !== tab.design.workspace) void this.openDesign(tab, workspace, file);
		else if (file && tab.design.activeFile !== file) void this.updateDesign(tab, { open: true, activeFile: file });
	},

	/**
	 * Pine's "send" from the Design pane: posts `text` with this extension's pins to the active draft/thread. The
	 * host formats the pins with the provider's `formatPins` and clears only the sent pins after acceptance.
	 */
	async submit(tab: Tab, text: string): Promise<void> {
		const ctx = await host().composer.get();
		try {
			await host().host("composer.send", { text, parentId: ctx.parentId, pinIds: tab.design.pins.map((p) => p.id) });
		} catch (e) {
			this.flash(`Could not send to the agent: ${e instanceof Error ? e.message : String(e)}`, "bad", 6000);
		}
	},
};
