// Designer renderer entry: Maestro mounts this module in its isolated extension document.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import type { ExtensionRendererContext } from "../host/extensions.ts";
import { DesignPanel } from "./Design.tsx";
import { bindHost } from "./pine/host.ts";
import { DISK, store, Tab } from "./pine/model.ts";
import "./index.css";

const POLL_MS = 2500;

function applyTheme(ctx: ExtensionRendererContext, theme: unknown): void {
	const dark = theme !== "light";
	document.documentElement.classList.toggle("dark", dark);
	document.documentElement.style.colorScheme = dark ? "dark" : "light";
	// The host's window bar (popout) matches the pane: Pine's `--bg` as the body renders it (`bg-background`).
	const background = getComputedStyle(document.body).backgroundColor;
	if (background && background !== "transparent" && background !== "rgba(0, 0, 0, 0)") {
		void ctx.rpc("ui.chrome", { background }).catch(() => undefined);
	}
}

type FocusPayload = { selection?: boolean; pinId?: string };

function focus(tab: Tab, p: FocusPayload): void {
	if (p?.pinId) {
		const pin = tab.design.pins.find((x) => x.id === p.pinId);
		if (pin) store.focusDesignElement(tab, pin.file, pin.nodeId, pin.workspace);
		return;
	}
	const sel = tab.design.selection;
	if (p?.selection && sel) store.focusDesignElement(tab, sel.file, sel.nodeId, sel.workspace);
}

/** Wires host events to Pine's change signals. Agent writes reach the canvas through `files.changed`, focus and a visible-only poll. */
function subscribe(ctx: ExtensionRendererContext, tab: Tab): () => void {
	const offs = [
		ctx.onEvent("theme", (theme) => applyTheme(ctx, theme)),
		ctx.onEvent("context.focus", (p: FocusPayload) => focus(tab, p)),
		ctx.onEvent("context.changed", () => void store.refreshDesign(tab)),
		ctx.onEvent("draft.changed", () => void store.refreshDesign(tab)),
		ctx.onEvent("design.changed", (p: { source?: string }) => {
			void store.refreshDesign(tab).then(() => {
				if (p?.source !== "agent") return;
				tab.designAgentTick++;
				tab.touch();
			});
		}),
		ctx.onEvent("design.workspace", () => DISK.touch()),
		ctx.onEvent("files.changed", () => DISK.touch()),
	];
	const onFocus = () => DISK.touch();
	const onVisible = () => document.visibilityState === "visible" && DISK.touch();
	window.addEventListener("focus", onFocus);
	document.addEventListener("visibilitychange", onVisible);
	const timer = window.setInterval(() => document.visibilityState === "visible" && DISK.touch(), POLL_MS);
	return () => {
		for (const off of offs) off();
		window.removeEventListener("focus", onFocus);
		document.removeEventListener("visibilitychange", onVisible);
		window.clearInterval(timer);
	};
}

export async function mount(el: HTMLElement, ctx: ExtensionRendererContext): Promise<() => void> {
	bindHost(ctx);
	applyTheme(ctx, ctx.theme);
	const tab = new Tab(ctx.task.id);
	await store.refreshDesign(tab);
	if (!tab.design.open) await store.updateDesign(tab, { open: true });
	const unsubscribe = subscribe(ctx, tab);
	el.classList.add("designer-root");
	const root = createRoot(el);
	root.render(
		<StrictMode>
			<DesignPanel tab={tab} />
		</StrictMode>,
	);
	return () => {
		unsubscribe();
		root.unmount();
	};
}
