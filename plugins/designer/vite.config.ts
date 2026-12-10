import fs from "node:fs";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin, type UserConfig } from "vite";

const root = import.meta.dirname;
const alias = { "@": path.resolve(root, "src/renderer") };

/**
 * The artboard frame has an opaque origin (`sandbox="allow-scripts"`), so a module script would be a CORS request
 * from origin "null". Its packaged script is a classic IIFE instead, loaded at the end of body like Pine's deferred
 * module; design.html is emitted beside it.
 */
const frameHtml = (): Plugin => ({
	name: "designer-frame-html",
	generateBundle() {
		const html = fs.readFileSync(path.resolve(root, "src/frame/design.html"), "utf8").replace(
			'<script type="module" src="./design-frame.ts"></script>',
			'<script src="./design-frame.js"></script>',
		);
		if (!html.includes('src="./design-frame.js"')) throw new Error("design.html no longer references ./design-frame.ts");
		this.emitFile({ type: "asset", fileName: "design.html", source: html });
	},
});

/** Three outputs, selected with `--mode`: the isolated renderer module, the sandboxed artboard frame, and the provider. */
const targets: Record<string, UserConfig> = {
	renderer: {
		plugins: [react(), tailwindcss({ optimize: false })],
		resolve: { alias },
		define: { "process.env.NODE_ENV": JSON.stringify("production") },
		build: {
			outDir: "dist/renderer",
			emptyOutDir: true,
			target: "chrome140",
			cssMinify: "esbuild",
			lib: { entry: path.resolve(root, "src/renderer/main.tsx"), formats: ["es"], fileName: () => "index.js", cssFileName: "index" },
			rolldownOptions: { output: { codeSplitting: false } },
		},
	},
	frame: {
		plugins: [frameHtml()],
		build: {
			outDir: "dist/frame",
			emptyOutDir: true,
			target: "chrome140",
			lib: { entry: path.resolve(root, "src/frame/design-frame.ts"), formats: ["iife"], name: "DesignerArtboard", fileName: () => "design-frame.js" },
		},
	},
	provider: {
		build: {
			outDir: "io.github.darylcecile.maestro",
			emptyOutDir: true,
			target: "es2024",
			minify: false,
			lib: { entry: path.resolve(root, "src/domain/provider.ts"), formats: ["es"], fileName: () => "provider.js" },
			rolldownOptions: { output: { codeSplitting: false } },
		},
	},
};

export default defineConfig(({ mode }) => {
	const config = targets[mode];
	if (!config) throw new Error(`vite --mode must be one of ${Object.keys(targets).join(", ")}`);
	return config;
});
