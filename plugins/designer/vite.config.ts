import path from "node:path";
import { defineConfig } from "vite";

const root = import.meta.dirname;

/** The no-import provider bundle. Maestro renders the Design workspace with its host-owned Designer specialist. */
export default defineConfig({
	build: {
		outDir: "io.github.darylcecile.maestro",
		emptyOutDir: true,
		target: "es2024",
		minify: false,
		lib: { entry: path.resolve(root, "src/domain/provider.ts"), formats: ["es"], fileName: () => "provider.js" },
		rolldownOptions: { output: { codeSplitting: false } },
	},
});
