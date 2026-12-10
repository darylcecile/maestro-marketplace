// Maestro provider for computer use. Wraps the ported Pine tool logic (computer.ts) as v2 extension
// tools on the host's desktop transport. No imports survive bundling: the output is one ESM file.
import type { ExtensionHost, ExtensionRuntime } from "./host-api.ts";

/** Provider export the host renders as owner settings, global to the installation. */
interface ExtensionConfiguration { title?: string; schema: Record<string, unknown>; defaults: Record<string, unknown> }
import { computer, type ComputerOptions, type McpContent, PICTURE_TOOLS, toolsFor } from "./computer.ts";
import { APP_LOOK, PLATFORM } from "./session.ts";

export const instructions = `The computer-use extension operates native apps on the owner's real desktop, in the owner's session, through Maestro's helper. Nothing runs in a virtual machine and nothing is recorded.
Start with apps. Read a window with app_snapshot and act on its [ref=...] references (app_press, app_set_text, app_menu); take a new snapshot after anything changes. When the app has no usable outline, look with app_screenshot and act by position (app_click, app_drag, app_scroll) in that last picture. app_type and app_key send keys to the named app only.
Each app needs the owner's approval for this run, and a whole-screen picture needs its own. When the owner refuses, stop and tell them; do not try another way to click or type. Maestro itself is never operated, only looked at.
Calls run one at a time. Screenshots return to you only; they are not saved.`;

interface ToolHost { signal: AbortSignal; extension?: ExtensionHost }

const NAMES = toolsFor(PLATFORM).map((t) => t.name);

/** Pine's options (mcp/computer.ts ComputerOptions) as owner settings, with Pine's defaults. */
export const configuration: ExtensionConfiguration = {
	title: "Computer use",
	schema: {
		type: "object",
		additionalProperties: false,
		properties: {
			images: { type: "boolean", title: "Screenshots and positions", description: "Offer app_screenshot, app_click, app_drag and app_scroll. Turn off for a model that cannot see pictures." },
			imageSize: { type: "integer", minimum: 320, maximum: 4000, title: "Screenshot size", description: "Longer side of a screenshot in pixels (at most 1.15 megapixels)." },
			block: { type: "array", uniqueItems: true, items: { type: "string", enum: NAMES }, title: "Blocked tools", description: "Tools the agent may not use." },
		},
	},
	defaults: { images: true, imageSize: 1280, block: [] },
};

/** Settings as the tools use them; anything malformed falls back to Pine's default. */
function optionsOf(value: unknown): ComputerOptions {
	const v = (value ?? {}) as Record<string, unknown>;
	const size = Number(v.imageSize);
	return {
		images: v.images !== false,
		imageSize: Number.isFinite(size) ? Math.round(Math.max(320, Math.min(4000, size))) : 1280,
		block: Array.isArray(v.block) ? v.block.filter((n): n is string => typeof n === "string" && NAMES.includes(n)) : [],
	};
}

/**
 * One Pine `computer()` per worker run: it holds the last picture and the steering glow's timing.
 * Its transport is the host of the call being served: a run that continues after an approval gets
 * a fresh ExtensionHost, and an earlier one's signal must not be kept. Its options are updated in
 * place on every call (Pine reads them per call), so a settings change keeps the last picture,
 * which records its own size.
 */
interface Run { tools: ReturnType<typeof computer>; host: ExtensionHost; options: ComputerOptions }
const runs = new Map<string, Run>();
const MAX_RUNS = 16;

function session(extension: ExtensionHost, options: ComputerOptions): Run {
	const key = `${extension.task.id}:${extension.extensionId}:${extension.task.runId ?? ""}`;
	let run = runs.get(key);
	if (!run) {
		const made: Run = { host: extension, options: { ...options }, tools: undefined! };
		made.tools = computer(made.options, { request: (command, args) => made.host.desktop.request({ command, args }) });
		run = made;
		runs.set(key, run);
		for (const old of runs.keys()) if (runs.size > MAX_RUNS && old !== key) runs.delete(old);
	}
	run.host = extension;
	Object.assign(run.options, options);
	return run;
}

/** A Pine result as the Copilot SDK's tool result: text, and pictures beside it. */
function toResult(result: string | McpContent[]) {
	if (typeof result === "string") return { resultType: "success" as const, textResultForLlm: result };
	const text = result.filter((c) => c.type === "text").map((c) => (c as { text: string }).text).join("\n");
	const images = result.filter((c): c is Extract<McpContent, { type: "image" }> => c.type === "image");
	return { resultType: "success" as const, textResultForLlm: text, binaryResultsForLlm: images.map((i) => ({ type: "image" as const, data: i.data, mimeType: i.mimeType, description: "Screenshot" })) };
}

/**
 * Every tool is declared; settings apply on each call, where a blocked tool, or a picture tool with
 * images off, is refused as Pine refuses a tool it does not offer. app_menu is declared as a look:
 * listing menus is inspection, and picking an entry asks the host for action access (the host also
 * classifies the helper's press as an action, so a read-only phase cannot pick).
 */
const LOOKS = [...APP_LOOK, "app_menu"];

export const tools = toolsFor(PLATFORM)
	.map((t) => ({
		name: t.name,
		description: t.description,
		permission: (LOOKS.includes(t.name) ? "read" : "write") as "read" | "write",
		readOnly: LOOKS.includes(t.name),
		parameters: { ...t.inputSchema, additionalProperties: false },
		async execute(input: Record<string, unknown>, host: ToolHost) {
			if (!host.extension) throw new Error("Computer use is available only to a task worker with desktop access.");
			host.signal.throwIfAborted();
			const options = optionsOf(await host.extension.configuration.get());
			if (!enabled(t.name, options)) throw new Error(`The owner has turned off ${t.name} in the Computer use settings.`);
			return toResult(await session(host.extension, options).tools.call(t.name, input));
		},
	}));

/** Pine's toolsOffered rule: a blocked tool, or a picture tool for a model that cannot see, is not offered. */
function enabled(name: string, options: ComputerOptions): boolean {
	return !options.block?.includes(name) && (options.images !== false || !PICTURE_TOOLS.includes(name));
}

export const runtime: ExtensionRuntime & { toolEnabled(name: string, configuration: Record<string, unknown>): boolean } = {
	rpc: {},
	toolEnabled: (name, configuration) => enabled(name, optionsOf(configuration)),
};
