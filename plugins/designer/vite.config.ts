import path from "node:path";
import { defineConfig } from "vite";

const root = import.meta.dirname;

/** The no-import provider bundle. React and @maestro/extensions are bundled in; Maestro renders the TSX surface with its host-owned Designer specialist. */
export default defineConfig({
	oxc: { jsx: { runtime: "automatic" } },
	define: { "process.env.NODE_ENV": JSON.stringify("production") },
	build: {
		outDir: "io.github.darylcecile.maestro",
		emptyOutDir: true,
		target: "es2024",
		minify: false,
		lib: { entry: path.resolve(root, "src/domain/provider.ts"), formats: ["es"], fileName: () => "provider.js" },
		rolldownOptions: { output: { codeSplitting: false } },
	},
});
