// Ported from Pine (https://github.com/pmndre/pine) mcp/computer.ts (`computer()`: start/wire/ask/stop)
// and mcp/lib.ts (`onLines`) at commit 097a20a7fb20d004dc1c6c761caf700fa3ecec3f. MIT License,
// Copyright (c) 2026 Paul Henschel; see ../LICENSE-PINE.
//
// The helper's JSON-lines client, as Pine runs it, separated from the tools so that the host,
// which owns the helper process in Maestro, can run the same proven logic. Not part of the
// provider bundle. Dependency-free: the host adapts its child process to HelperChannel.

/** One running helper as the host started it: lines in, lines out. */
export interface HelperChannel {
	/** Writes one request line (without the newline). */
	send(line: string): void;
	/** Each line the helper writes on stdout, cut at "\n" only (see `lines`). */
	onLine(each: (line: string) => void): void;
	/** Called once when the helper ends, with the last of what it wrote to stderr. */
	onExit(done: (stderrTail: string) => void): void;
	kill(): void;
}

/** An answer of `{ ok: false }`, or one this client makes ("ended", "timeout", "building"). */
export class HelperError extends Error {
	code: string;
	constructor(code: string, message: string) {
		super(message);
		this.code = code;
	}
}

/** Per-command timeouts, as Pine sets them. Everything else waits 20 s. */
export const HELPER_TIMEOUT_MS: Record<string, number> = { open: 25_000, type: 25_000 };

/**
 * A line splitter that cuts at "\n" and nowhere else. (readline also cuts at U+2028 and U+2029,
 * which JSON leaves as they are inside a text: a message holding one would arrive as two halves.)
 */
export function lines(each: (line: string) => void): { push(text: string): void; end(): void } {
	let rest = "";
	return {
		push(text) {
			rest += text;
			for (let i = rest.indexOf("\n"); i >= 0; i = rest.indexOf("\n")) {
				const line = rest.slice(0, i);
				rest = rest.slice(i + 1);
				each(line.endsWith("\r") ? line.slice(0, -1) : line);
			}
		},
		end() {
			if (rest) each(rest);
			rest = "";
		},
	};
}

/**
 * A helper started on first use, asked one command at a time by id. A call does not wait longer
 * than `patience` for a helper that is still being built ("building"); a command that hangs kills
 * that helper ("timeout"), and the next command starts a new one.
 */
export function helperClient(launch: () => Promise<HelperChannel>, patience = 20_000) {
	let child: HelperChannel | undefined;
	let starting: Promise<HelperChannel> | undefined;
	const waiting = new Map<number, { to: HelperChannel; answer(msg: any): void }>();
	let ids = 0;

	const wire = (c: HelperChannel) => {
		c.onLine((line) => {
			try {
				const msg = JSON.parse(line);
				waiting.get(msg.id)?.answer(msg);
			} catch {
				// not an answer
			}
		});
		c.onExit((last) => {
			if (child === c) child = undefined;
			const why = last.trim().split("\n").at(-1);
			// Only what was asked of this helper: a new one may be at work already.
			for (const w of [...waiting.values()]) if (w.to === c) w.answer({ ok: false, code: "ended", error: `Maestro's helper for app control stopped${why ? `: ${why.slice(0, 300)}` : ""}. Try once more.` });
		});
	};
	const start = (): Promise<HelperChannel> => {
		if (child) return Promise.resolve(child);
		starting ??= launch().then(
			(c) => {
				wire(c);
				child = c;
				starting = undefined;
				return c;
			},
			(e) => {
				starting = undefined;
				throw e;
			},
		);
		// The build goes on, and the next call finds it done.
		let timer: ReturnType<typeof setTimeout> | undefined;
		const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new HelperError("building", "The helper is being prepared.")), patience)));
		starting.catch(() => {});
		return Promise.race([starting, late]).finally(() => clearTimeout(timer));
	};
	/** Ends the helper; the next command starts a new one (as after a new macOS grant). */
	const stop = () => {
		const c = child;
		child = undefined;
		c?.kill();
	};
	const ask = async (cmd: string, params: Record<string, unknown> = {}, ms = HELPER_TIMEOUT_MS[cmd] ?? 20_000): Promise<Record<string, any>> => {
		const c = await start();
		return new Promise((resolve, reject) => {
			const id = ++ids;
			const timer = setTimeout(() => {
				waiting.delete(id);
				// Whatever it hangs on, a new helper does not.
				if (child === c) stop();
				reject(new HelperError("timeout", "The app did not answer in time. It may be busy or showing a dialog. Look at it again (app_snapshot) before you go on."));
			}, ms);
			waiting.set(id, {
				to: c,
				answer(msg) {
					clearTimeout(timer);
					waiting.delete(id);
					if (msg.ok) {
						const { id: _id, ok: _ok, ...rest } = msg;
						resolve(rest);
					} else reject(new HelperError(String(msg.code ?? "failed"), String(msg.error ?? "")));
				},
			});
			c.send(JSON.stringify({ ...params, id, cmd }));
		});
	};
	return { ask, stop };
}
