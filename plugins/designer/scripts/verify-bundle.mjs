// Checks the built package against Maestro's installer rules: a no-import provider bundle, and asset limits
// (10 MiB per file, 50 MiB and 1000 files per package).
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const problems = [];

const provider = fs.readFileSync(path.join(root, "io.github.darylcecile.maestro/provider.js"), "utf8");
if (/^\s*import\b|\bimport\s*\(|\brequire\s*\(/m.test(provider)) problems.push("provider.js must not import or require modules");
for (const name of ["runtime", "tools", "instructions"]) {
	if (!new RegExp(`export\\s*\\{[^}]*\\b${name}\\b`).test(provider)) problems.push(`provider.js does not export ${name}`);
}

const SKIP = new Set(["node_modules", ".git", "test"]);
let files = 0;
let bytes = 0;
const walk = (dir) => {
	for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
		if (SKIP.has(e.name)) continue;
		const full = path.join(dir, e.name);
		if (e.isDirectory()) walk(full);
		else if (e.isFile()) {
			const size = fs.statSync(full).size;
			files++;
			bytes += size;
			if (size > 10 * 1024 * 1024) problems.push(`${path.relative(root, full)} is larger than 10 MiB`);
		}
	}
};
walk(root);
if (files > 1000) problems.push(`package has ${files} files (max 1000)`);
if (bytes > 50 * 1024 * 1024) problems.push(`package is ${(bytes / 1048576).toFixed(1)} MiB (max 50 MiB)`);

if (problems.length) {
	console.error(problems.map((p) => `✗ ${p}`).join("\n"));
	process.exit(1);
}
console.log(`✓ provider has no imports; package ${files} files, ${(bytes / 1048576).toFixed(2)} MiB`);
