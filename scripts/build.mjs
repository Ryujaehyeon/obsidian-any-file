import esbuild from "esbuild";
import { builtinModules } from "node:module";

const prod = process.argv[2] === "production";

const ctx = await esbuild.context({
	entryPoints: ["src/main.ts"],
	bundle: true,
	external: [
		"obsidian",
		"electron",
		// Shared with Obsidian: the editor core must be the same instance.
		"@codemirror/state",
		"@codemirror/view",
		"@codemirror/search",
		// @codemirror/language, @codemirror/commands and @lezer/* are bundled on purpose:
		// Obsidian's exported @lezer/highlight is not the instance its language package
		// tags tokens with, so highlighting only works when they come from one bundle.
		...builtinModules,
	],
	format: "cjs",
	target: "es2018",
	logLevel: "info",
	sourcemap: prod ? false : "inline",
	treeShaking: true,
	minify: prod,
	outfile: "main.js",
});

if (prod) {
	await ctx.rebuild();
	process.exit(0);
} else {
	await ctx.watch();
}
