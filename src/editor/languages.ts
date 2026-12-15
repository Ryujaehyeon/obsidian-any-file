import { HighlightStyle, StreamLanguage, syntaxHighlighting } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { tags as t } from "@lezer/highlight";
import type { TFile } from "obsidian";

import { python } from "@codemirror/legacy-modes/mode/python";
import { javascript, json, typescript } from "@codemirror/legacy-modes/mode/javascript";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { powerShell } from "@codemirror/legacy-modes/mode/powershell";
import { yaml } from "@codemirror/legacy-modes/mode/yaml";
import { toml } from "@codemirror/legacy-modes/mode/toml";
import { properties } from "@codemirror/legacy-modes/mode/properties";
import { xml, html } from "@codemirror/legacy-modes/mode/xml";
import { css, sCSS } from "@codemirror/legacy-modes/mode/css";
import { c, cpp, csharp, java } from "@codemirror/legacy-modes/mode/clike";
import { go } from "@codemirror/legacy-modes/mode/go";
import { rust } from "@codemirror/legacy-modes/mode/rust";
import { standardSQL } from "@codemirror/legacy-modes/mode/sql";
import { stex } from "@codemirror/legacy-modes/mode/stex";
import { cmake } from "@codemirror/legacy-modes/mode/cmake";
import { dockerFile } from "@codemirror/legacy-modes/mode/dockerfile";
import { diff } from "@codemirror/legacy-modes/mode/diff";
import { lua } from "@codemirror/legacy-modes/mode/lua";
import { ruby } from "@codemirror/legacy-modes/mode/ruby";
import { perl } from "@codemirror/legacy-modes/mode/perl";
import { nginx } from "@codemirror/legacy-modes/mode/nginx";
import { batch, gettext, makefile } from "./extra-modes";
import { rst } from "../rst/stream-mode";

/** Language name (shown in the language menu) -> a factory for its CodeMirror language. */
const LANGUAGES: Record<string, () => Extension> = {
	Python: () => StreamLanguage.define(python),
	JavaScript: () => StreamLanguage.define(javascript),
	TypeScript: () => StreamLanguage.define(typescript),
	JSON: () => StreamLanguage.define(json),
	Shell: () => StreamLanguage.define(shell),
	PowerShell: () => StreamLanguage.define(powerShell),
	Batch: () => StreamLanguage.define(batch),
	YAML: () => StreamLanguage.define(yaml),
	TOML: () => StreamLanguage.define(toml),
	"INI / properties": () => StreamLanguage.define(properties),
	XML: () => StreamLanguage.define(xml),
	HTML: () => StreamLanguage.define(html),
	CSS: () => StreamLanguage.define(css),
	SCSS: () => StreamLanguage.define(sCSS),
	C: () => StreamLanguage.define(c),
	"C++": () => StreamLanguage.define(cpp),
	"C#": () => StreamLanguage.define(csharp),
	Java: () => StreamLanguage.define(java),
	Go: () => StreamLanguage.define(go),
	Rust: () => StreamLanguage.define(rust),
	SQL: () => StreamLanguage.define(standardSQL),
	"LaTeX / TeX": () => StreamLanguage.define(stex),
	CMake: () => StreamLanguage.define(cmake),
	Dockerfile: () => StreamLanguage.define(dockerFile),
	Diff: () => StreamLanguage.define(diff),
	Lua: () => StreamLanguage.define(lua),
	Ruby: () => StreamLanguage.define(ruby),
	Perl: () => StreamLanguage.define(perl),
	Nginx: () => StreamLanguage.define(nginx),
	reStructuredText: () => StreamLanguage.define(rst),
	Makefile: () => StreamLanguage.define(makefile),
	Gettext: () => StreamLanguage.define(gettext),
};

export const LANGUAGE_NAMES: readonly string[] = Object.keys(LANGUAGES).sort((a, b) => a.localeCompare(b));

const BY_EXTENSION: Record<string, string> = {
	py: "Python",
	pyw: "Python",
	js: "JavaScript",
	mjs: "JavaScript",
	cjs: "JavaScript",
	jsx: "JavaScript",
	ts: "TypeScript",
	tsx: "TypeScript",
	json: "JSON",
	sh: "Shell",
	bash: "Shell",
	zsh: "Shell",
	env: "Shell",
	ps1: "PowerShell",
	psm1: "PowerShell",
	bat: "Batch",
	cmd: "Batch",
	yaml: "YAML",
	yml: "YAML",
	toml: "TOML",
	ini: "INI / properties",
	cfg: "INI / properties",
	conf: "INI / properties",
	properties: "INI / properties",
	xml: "XML",
	graphml: "XML",
	vcxproj: "XML",
	csproj: "XML",
	svg: "XML",
	plist: "XML",
	html: "HTML",
	htm: "HTML",
	css: "CSS",
	scss: "SCSS",
	c: "C",
	h: "C",
	cpp: "C++",
	cc: "C++",
	cxx: "C++",
	hpp: "C++",
	hh: "C++",
	cs: "C#",
	java: "Java",
	go: "Go",
	rs: "Rust",
	sql: "SQL",
	tex: "LaTeX / TeX",
	sty: "LaTeX / TeX",
	cls: "LaTeX / TeX",
	ist: "LaTeX / TeX",
	bib: "LaTeX / TeX",
	cmake: "CMake",
	diff: "Diff",
	patch: "Diff",
	lua: "Lua",
	rb: "Ruby",
	pl: "Perl",
	pm: "Perl",
	rst: "reStructuredText",
	mk: "Makefile",
	po: "Gettext",
	pot: "Gettext",
};

const BY_FILENAME: Record<string, string> = {
	makefile: "Makefile",
	gnumakefile: "Makefile",
	dockerfile: "Dockerfile",
	"cmakelists.txt": "CMake",
	latexmkrc: "Perl",
	".latexmkrc": "Perl",
	latexmkjarc: "Perl",
	gemfile: "Ruby",
	rakefile: "Ruby",
};

export function detectLanguage(file: TFile | null): string | null {
	if (!file) return null;
	return BY_FILENAME[file.name.toLowerCase()] ?? BY_EXTENSION[file.extension] ?? null;
}

const cache = new Map<string, Extension>();

/** The CodeMirror language for `name`, created once and reused. */
export function languageExtension(name: string | null): Extension {
	const create = name ? LANGUAGES[name] : undefined;
	if (!name || !create) return [];
	let extension = cache.get(name);
	if (!extension) {
		extension = create();
		cache.set(name, extension);
	}
	return extension;
}

/** Colours come from Obsidian's own code-block variables, so themes apply. */
export const obsidianHighlighting: Extension = syntaxHighlighting(
	HighlightStyle.define([
		{
			tag: [
				t.keyword,
				t.controlKeyword,
				t.operatorKeyword,
				t.modifier,
				t.definitionKeyword,
				t.moduleKeyword,
			],
			color: "var(--code-keyword)",
		},
		{ tag: [t.string, t.special(t.string), t.regexp, t.character], color: "var(--code-string)" },
		{
			tag: [t.comment, t.lineComment, t.blockComment],
			color: "var(--code-comment)",
			fontStyle: "italic",
		},
		{ tag: [t.meta, t.processingInstruction], color: "var(--code-comment)" },
		{ tag: [t.number, t.bool, t.atom, t.null, t.unit], color: "var(--code-value)" },
		{
			tag: [
				t.function(t.variableName),
				t.definition(t.variableName),
				t.definition(t.function(t.variableName)),
			],
			color: "var(--code-function)",
		},
		{ tag: [t.propertyName, t.attributeName, t.labelName], color: "var(--code-property)" },
		{
			tag: [t.tagName, t.typeName, t.className, t.namespace, t.standard(t.variableName)],
			color: "var(--code-tag)",
		},
		{ tag: [t.special(t.variableName), t.self], color: "var(--code-important)" },
		{ tag: [t.operator, t.derefOperator], color: "var(--code-operator)" },
		{ tag: [t.punctuation, t.bracket, t.separator], color: "var(--code-punctuation)" },
		{ tag: t.heading, color: "var(--code-important)", fontWeight: "bold" },
		{ tag: t.strong, fontWeight: "bold" },
		{ tag: t.emphasis, fontStyle: "italic" },
		{ tag: [t.link, t.url], color: "var(--text-accent)", textDecoration: "underline" },
		{ tag: t.monospace, color: "var(--code-string)" },
		{ tag: t.inserted, color: "var(--color-green)" },
		{ tag: t.deleted, color: "var(--color-red)" },
		{ tag: t.contentSeparator, color: "var(--code-punctuation)" },
		{ tag: t.invalid, color: "var(--text-error)" },
	]),
);
