// Ported from pmndre/pine @ 097a20a7fb20d004dc1c6c761caf700fa3ecec3f: extension/popup.js
// Copyright (c) 2026 Paul Henschel. MIT License; full notice in LICENSE-PINE beside this file.
// Maestro changes: native host io.github.darylcecile.maestro.browser, Maestro names in what the owner reads, pointer label "Maestro".
// What the toolbar button shows: whether pine is connected, and the groups its agents work in.
const $ = (id) => document.getElementById(id);

function draw(state) {
	const on = state?.connected === true;
	$("dot").toggleAttribute("data-on", on);
	$("title").textContent = on ? "Connected to Maestro" : "Not connected to Maestro";
	const groups = $("groups");
	groups.replaceChildren();
	if (on) {
		const list = state.groups ?? [];
		$("line").textContent = list.length ? "Your agents work in these tab groups:" : "No agent works in this browser right now.";
		for (const g of list) {
			const row = document.createElement("li");
			const name = document.createElement("span");
			name.textContent = g.title;
			const count = document.createElement("span");
			count.className = "quiet";
			count.textContent = `${g.tabs} ${g.tabs === 1 ? "tab" : "tabs"}${g.working ? "" : ", idle"}`;
			row.append(name, count);
			groups.append(row);
		}
		$("hint").textContent = "Drag a tab into a group to hand it to that agent. Drag it out to take it back.";
	} else {
		const missing = /not found/i.test(state?.why ?? "");
		$("line").textContent = missing ? "Maestro has not been connected to this browser yet." : "Maestro does not answer.";
		$("hint").textContent = missing ? "In Maestro: the browser-use extension's settings > Connect. This browser then connects by itself within half a minute." : (state?.why ?? "");
	}
	$("again").hidden = on;
}

const ask = (what) => chrome.runtime.sendMessage({ ask: what }).then(draw, () => draw(undefined));
$("again").addEventListener("click", () => {
	void ask("connect");
	setTimeout(() => void ask("state"), 800);
});
void ask("state");
