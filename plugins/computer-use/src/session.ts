// Ported from Pine (https://github.com/pmndre/pine) src/computer.ts at commit
// 097a20a7fb20d004dc1c6c761caf700fa3ecec3f. MIT License, Copyright (c) 2026 Paul Henschel; see
// ../LICENSE-PINE. Pine's `computerSession` (owner + auto/bypass level) is not ported: in Maestro
// the host decides who gets app control through its native-UI approval (see HOST-API-REQUEST.md).
//
// What a call is about: whether it only looks, and which app the owner's yes is kept under.
// Free of Node imports, so the host can use it without loading the tools.

export type Env = Record<string, string | undefined>;

const proc = (globalThis as { process?: { platform?: string; env?: Env } }).process;
/** The system and environment this runs in, where there is a Node-like `process`. */
export const PLATFORM: string = proc?.platform ?? "unknown";
export const ENV: Env = proc?.env ?? {};

/** The tools that only look. Everything else acts in an app. */
export const APP_LOOK = ["apps", "app_snapshot", "app_screenshot"];

/**
 * Whether a call starts as a look or an action. app_menu starts as a look: listing menus changes
 * nothing, and the tool asks for action access itself just before it picks an entry.
 */
export function toolAccess(tool: string, _input?: unknown): "read" | "action" {
	return APP_LOOK.includes(tool) || tool === "app_menu" ? "read" : "action";
}

/** What a picture shows when it was asked for without an app. */
export const WHOLE_SCREEN = "the whole screen";

/**
 * Which app a call is about: the name as the model gave it, and the key the owner's yes is kept
 * under for the run. `apps` names none and is not asked about. A call that should name an app and
 * does not gets none either: the tool refuses it.
 */
export function appTarget(tool: string, input: unknown): { key: string; name: string } | undefined {
	if (tool === "apps") return undefined;
	const given = (input as { app?: unknown } | undefined)?.app;
	const name = typeof given === "string" ? given.trim() : "";
	if (name) return { key: `app:${name.toLowerCase()}`, name };
	return tool === "app_screenshot" ? { key: "screen", name: WHOLE_SCREEN } : undefined;
}

/**
 * Whether this system has a screen app control can work on: macOS, Windows, and Linux with an X11
 * display. A Wayland session has none for it: there a program may neither read where another
 * app's windows are nor send it keys, and the X11 tools would reach only some of the apps.
 */
export function hasDesktop(platform: string = PLATFORM, env: Env = ENV): boolean {
	if (platform === "darwin" || platform === "win32") return true;
	if (platform !== "linux") return false;
	return Boolean(env.DISPLAY) && !env.WAYLAND_DISPLAY && env.XDG_SESSION_TYPE !== "wayland";
}
