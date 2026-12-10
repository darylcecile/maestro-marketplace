// Ported from pmndre/pine @ 097a20a7fb20d004dc1c6c761caf700fa3ecec3f: mcp/browser.ts (ALWAYS_BLOCKED, CORE_TOOLS, CHROME_TOOLS,
// NO_CHROME, LOOKS, isBrowserSteering, GLOW_MS) and what the agent is told by browser_to_chrome / browser_to_pine.
// Copyright (c) 2026 Paul Henschel. MIT License; full notice in ../../LICENSE-PINE (package root).
// Maestro changes: the browser is only ever the owner's own (Chrome, Brave or Edge), so browser_to_chrome/to_pine are
// browser_connect/browser_disconnect, and the window tools (browser_show/hide) are gone. Lists here use the official
// names; what the agent reads uses the public browser_use_ names (publicName).

/** Never offered: they execute code in the host or hand local files to a page. */
export const ALWAYS_BLOCKED = ["browser_run_code_unsafe", "browser_file_upload", "browser_drop", "browser_install", "browser_storage_state", "browser_set_storage_state"];

/** Enough to read and operate a page. */
export const CORE_TOOLS = [
	"browser_navigate", "browser_navigate_back", "browser_snapshot", "browser_find", "browser_click", "browser_type", "browser_fill_form",
	"browser_press_key", "browser_select_option", "browser_hover", "browser_wait_for", "browser_tabs", "browser_handle_dialog", "browser_close",
	"browser_take_screenshot", "browser_console_messages",
	"browser_mouse_move_xy", "browser_mouse_click_xy", "browser_mouse_drag_xy", "browser_mouse_down", "browser_mouse_up", "browser_mouse_wheel",
];

/** Calls that only look at a page. Everything else acts on it or leaves it. */
export const LOOKS = ["browser_snapshot", "browser_take_screenshot", "browser_console_messages", "browser_find", "browser_network_requests", "browser_network_request"];
export const looksOnly = (name: string, args: any) => LOOKS.includes(name) || (name === "browser_tabs" && args?.action === "list");

export const CONNECT_TOOLS = ["browser_connect", "browser_disconnect"];

/**
 * The agent sees every tool of this package as browser_use_<name>: Maestro's own embedded browser extension has tools
 * named browser_navigate, browser_click and so on, and two providers may not share a tool name. The backend and
 * Playwright get the official browser_<name>.
 */
export const PUBLIC_PREFIX = "browser_use_";
export const publicName = (official: string) => `${PUBLIC_PREFIX}${official.replace(/^browser_/, "")}`;
/** A tool name as an owner or the agent wrote it (either form), as the official browser_<name>. */
export const officialName = (name: string) => (name.startsWith(PUBLIC_PREFIX) ? `browser_${name.slice(PUBLIC_PREFIX.length)}` : name);

/** Calls that actively steer a page (not read-only lookups, waits, closing, or connecting). */
export function isBrowserSteering(name: string, args: any): boolean {
	if (!name || looksOnly(name, args) || CONNECT_TOOLS.includes(name)) return false;
	if (name === "browser_close" || name === "browser_wait_for") return false;
	if (name === "browser_tabs" && args?.action === "close") return false;
	return true;
}

export const CONNECT_DESCRIPTION =
	"Work in your owner's own browser (Chrome, Brave or Edge): a tab group named Maestro there, with your owner's logins. Call it first, before you open anything, when your owner says \"my browser\", \"Chrome\", \"Brave\" or \"Edge\" or speaks of a tab of theirs. You work only in the tabs of that group; your owner drags a tab into the group to hand it to you. Name the browser only when your owner named one.";
export const DISCONNECT_DESCRIPTION = "Let go of your owner's browser for this task. The tabs you opened there are closed; your owner's tabs stay open.";

export const NO_CHROME =
	"Your owner's browser is not connected to Maestro. Tell them what it takes: Maestro's browser extension in Chrome, Brave or Edge, connected in the browser-use extension's settings in Maestro, and that browser has to be running.";

export const connected = (browser: string | null | undefined, page: string | undefined, others: { title: string; url: string }[]) =>
	`Your browser is a tab group named Maestro in your owner's own browser${browser ? ` (${browser})` : ""}, with their logins. Tell them it is there. You work only in the tabs of that group: the ones you open, and the ones your owner drags into it to hand them to you. Your owner uses these tabs too, so look at a page (browser_use_snapshot) before you act on it. Never move your owner's real mouse or press their keys for something on a page. browser_use_disconnect lets go of it.${page ? `\nYou are on: ${page}` : ""}${others.length ? `\nTabs your owner put into the group:\n${others.map((t) => `- ${t.title.slice(0, 120) || "a page"} (${t.url.slice(0, 300)})`).join("\n")}\nbrowser_use_tabs lists and selects them.` : ""}`;

export const notWhereLeft = (where: string, snapshot: string) =>
	`Not done: the browser is not where you left it. Your owner uses the same browser and has probably opened this page: ${where}.\nIf what your owner asked for can be done on this page or this site, do it here. For anything else open a new tab (browser_use_tabs with action "new") instead of leaving their page. This is the page now:\n\n${snapshot}`;

export const changedNotice = (where: string) => `The browser has changed since you last looked (your owner uses this browser too). You are now on: ${where}.`;

/** Only http(s) and about:blank are opened by the agent. */
export function refusedUrl(raw: unknown): string | undefined {
	if (typeof raw !== "string" || !raw.trim()) return undefined;
	const text = raw.trim();
	if (text === "about:blank") return undefined;
	try {
		const u = new URL(text);
		if (u.protocol === "http:" || u.protocol === "https:") return undefined;
	} catch {}
	return `Refused URL "${text.slice(0, 120)}": only http://, https://, and about:blank are allowed.`;
}
