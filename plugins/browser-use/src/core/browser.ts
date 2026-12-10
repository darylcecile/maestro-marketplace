// Ported from pmndre/pine @ 097a20a7fb20d004dc1c6c761caf700fa3ecec3f: mcp/browser.ts (readTabs, changedTab, Tabs).
// Copyright (c) 2026 Paul Henschel. MIT License; full notice in ../../LICENSE-PINE (package root).

export interface BrowserTab {
	title: string;
	url: string;
}
export interface Tabs {
	tabs: BrowserTab[];
	current: number;
}

/**
 * Playwright's list of tabs ("- 0: (current) [Title](address)"), read. An answer given while a tab came or went
 * holds the list twice: the last one counts.
 */
export function readTabs(text: string): Tabs {
	let tabs: BrowserTab[] = [];
	let current = 0;
	for (const m of text.matchAll(/^- (\d+):( \(current\))? \[(.*)\]\((\S*)\)\s*$/gm)) {
		if (m[1] === "0" && tabs.length) (tabs = []), (current = 0);
		if (m[2]) current = tabs.length;
		tabs.push({ title: m[3], url: m[4] });
	}
	return { tabs, current };
}

/**
 * Which tab somebody other than the agent changed, if any: a tab that was not there (the last such one), else the
 * agent's own tab if its address is another now, else another tab whose address changed. Undefined when nothing changed.
 */
export function changedTab(before: Tabs, now: Tabs): number | undefined {
	if (!now.tabs.length) return undefined;
	if (now.tabs.length > before.tabs.length) return now.tabs.length - 1;
	const bare = (url: string | undefined) => url?.replace(/#.*$/, "");
	const moved = now.tabs.map((t, i) => (bare(t.url) !== bare(before.tabs[i]?.url) ? i : -1)).filter((i) => i >= 0);
	if (!moved.length) return now.tabs.length < before.tabs.length || now.current !== before.current ? now.current : undefined;
	return moved.includes(now.current) ? now.current : moved.at(-1);
}
