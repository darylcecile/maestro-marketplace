import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
// Keep emitted tests inside the package so imports resolve its installed dependencies.
const out = mkdtempSync(path.join(root, "node_modules/.designer-tests-"));
try {
	writeFileSync(path.join(out, "package.json"), '{"type":"module"}\n');
	execFileSync("tsc", ["-p", "tsconfig.json", "--noEmit", "false", "--rewriteRelativeImportExtensions", "--outDir", out], { cwd: root, stdio: "inherit" });
	const tests = readdirSync(path.join(out, "test")).filter((file) => file.endsWith(".test.js")).map((file) => path.join(out, "test", file));
	execFileSync(process.execPath, ["--test", ...tests], { cwd: root, stdio: "inherit" });
} finally {
	rmSync(out, { recursive: true, force: true });
}
