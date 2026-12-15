/**
 * A small reStructuredText -> Markdown converter, good enough to *read* rst files
 * with Obsidian's own renderer. It covers the common parts (titles, inline markup,
 * links, lists, literal and code blocks, admonitions, images, comments). Anything it
 * does not know is passed through as text, never dropped.
 */

const ADORNMENT = /^([=\-`:'"~^_*+#<>.])\1{2,}\s*$/;
const ADMONITIONS: Record<string, string> = {
	note: "note",
	tip: "tip",
	hint: "tip",
	important: "important",
	warning: "warning",
	caution: "caution",
	danger: "danger",
	error: "error",
	attention: "warning",
	seealso: "info",
	todo: "todo",
	versionadded: "info",
	versionchanged: "info",
	deprecated: "warning",
};

function indentOf(line: string): number {
	return line.length - line.trimStart().length;
}

/** Collect the indented block that follows line `start` (blank lines included). */
function takeBlock(lines: string[], start: number, minIndent: number): { body: string[]; next: number } {
	const body: string[] = [];
	let i = start;
	while (i < lines.length && (lines[i].trim() === "" || indentOf(lines[i]) >= minIndent)) {
		body.push(lines[i]);
		i++;
	}
	while (body.length && body[body.length - 1].trim() === "") {
		body.pop();
		i--;
	}
	const cut = Math.min(...body.filter((l) => l.trim()).map(indentOf), Infinity);
	return { body: body.map((l) => l.slice(Number.isFinite(cut) ? cut : 0)), next: i };
}

/** |name| substitutions defined anywhere in the document being converted. */
let substitutions = new Map<string, string>();

function applySubstitutions(text: string): string {
	if (!substitutions.size) return text;
	return text.replace(/\|([^|\s][^|]*)\|(_{0,2})/g, (m, name: string) => substitutions.get(name) ?? m);
}

export function inlineRst(text: string): string {
	return (
		applySubstitutions(text)
			// `<url>`_ -> <url>
			.replace(/`<([^>`]+)>`_{1,2}/g, "<$1>")
			// `text <url>`_  and  `text <url>`__
			.replace(
				/`([^`<]+?)\s*<([^>`]+)>`_{1,2}/g,
				(_m, t: string, u: string) => `[${t.trim()}](${u.trim()})`,
			)
			// :role:`text <target>` -> text ; :role:`text` -> `text`
			.replace(/:[\w:+-]+:`([^`<]+?)\s*<[^>`]+>`/g, "$1")
			.replace(/:(?:math):`([^`]+)`/g, "$$$1$$")
			.replace(/:[\w:+-]+:`([^`]+)`/g, "`$1`")
			// ``literal``
			.replace(/``([^`]+)``/g, "`$1`")
			// `reference`_ -> reference
			.replace(/`([^`]+)`_{1,2}/g, "$1")
			// footnote / citation references [1]_ [#]_ [name]_
			.replace(/\[([\w#*-]+)\]_/g, "[$1]")
			// |substitution| left as is; bare word_ references
			.replace(/\b([\w-]+)_(?=\s|$|[.,;:!?)])/g, "$1")
	);
}

function collectSubstitutions(lines: string[]): Map<string, string> {
	const map = new Map<string, string>();
	for (let i = 0; i < lines.length; i++) {
		const m = lines[i].match(/^\.\.\s+\|([^|]+)\|\s+([\w-]+)::\s*(.*)$/);
		if (!m) continue;
		const [, name, kind, arg] = m;
		const opts: Record<string, string> = {};
		for (let j = i + 1; j < lines.length && /^\s+:[\w-]+:/.test(lines[j]); j++) {
			const o = lines[j].match(/^\s+:([\w-]+):\s*(.*)$/);
			if (o) opts[o[1]] = o[2];
		}
		if (kind === "image") {
			const img = `![${opts.alt ?? name}](${arg.trim()})`;
			map.set(name, opts.target ? `[${img}](${opts.target})` : img);
		} else if (kind === "replace") {
			map.set(name, arg.trim());
		} else if (kind === "unicode") {
			map.set(name, arg.trim());
		}
	}
	return map;
}

export function rstToMarkdown(source: string): string {
	const lines = source.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n");
	const outer = substitutions;
	const local = collectSubstitutions(lines);
	if (local.size) substitutions = new Map([...outer, ...local]);
	try {
		return convert(lines);
	} finally {
		substitutions = outer;
	}
}

function convert(lines: string[]): string {
	const out: string[] = [];
	const levels: string[] = [];
	const levelOf = (key: string): number => {
		let i = levels.indexOf(key);
		if (i < 0) {
			levels.push(key);
			i = levels.length - 1;
		}
		return Math.min(i + 1, 6);
	};

	let i = 0;
	while (i < lines.length) {
		const line = lines[i];
		const next = lines[i + 1] ?? "";

		// Overlined title: ===\nTitle\n===
		if (
			ADORNMENT.test(line) &&
			lines[i + 2] !== undefined &&
			ADORNMENT.test(lines[i + 2]) &&
			lines[i + 1].trim()
		) {
			out.push(`${"#".repeat(levelOf("over" + line.trim()[0]))} ${inlineRst(lines[i + 1].trim())}`, "");
			i += 3;
			continue;
		}
		// Underlined title: Title\n=====
		if (
			line.trim() &&
			indentOf(line) === 0 &&
			ADORNMENT.test(next) &&
			next.trim().length >= Math.min(line.trim().length, 3)
		) {
			out.push(`${"#".repeat(levelOf(next.trim()[0]))} ${inlineRst(line.trim())}`, "");
			i += 2;
			continue;
		}
		// Transition
		if (ADORNMENT.test(line) && (out.length === 0 || out[out.length - 1] === "")) {
			out.push("---");
			i++;
			continue;
		}

		const directive = line.match(/^(\s*)\.\.\s+([\w:-]+)::\s*(.*)$/);
		if (directive) {
			const [, ind, rawName, arg] = directive;
			const name = rawName.toLowerCase().replace(/^\w+:/, "");
			let j = i + 1;
			// Directive options (:linenos: etc.)
			while (j < lines.length && /^\s+:[\w-]+:/.test(lines[j])) j++;
			const { body, next: after } = takeBlock(lines, j, ind.length + 1);
			i = after;

			if (name === "code-block" || name === "code" || name === "sourcecode" || name === "highlight") {
				if (name === "highlight") continue;
				out.push(
					"```" + arg.trim(),
					...body.filter((_l, k) => k > 0 || body[0].trim() !== ""),
					"```",
					"",
				);
			} else if (name === "image" || name === "figure") {
				out.push(`![](${arg.trim()})`);
				const caption = body.filter((l) => l.trim()).join(" ");
				if (name === "figure" && caption) out.push("", `*${inlineRst(caption)}*`);
				out.push("");
			} else if (ADMONITIONS[name] || name === "admonition") {
				const kind = ADMONITIONS[name] ?? "note";
				const title = name === "admonition" ? arg : "";
				const first = name !== "admonition" && arg ? [arg] : [];
				const inner = rstToMarkdown([...first, ...body].join("\n")).trim();
				out.push(`> [!${kind}]${title ? " " + inlineRst(title) : ""}`);
				for (const l of inner.split("\n")) out.push(l ? `> ${l}` : ">");
				out.push("");
			} else if (name === "math") {
				out.push("$$", arg ? arg : "", ...body, "$$", "");
			} else if (
				name === "toctree" ||
				name === "contents" ||
				name === "index" ||
				name === "only" ||
				name === "raw"
			) {
				const items = body.filter((l) => l.trim() && !l.trim().startsWith(":"));
				if (name === "toctree" && items.length) out.push(...items.map((l) => `- ${l.trim()}`), "");
			} else if (
				name === "epigraph" ||
				name === "pull-quote" ||
				name === "highlights" ||
				name === "rubric"
			) {
				const inner = rstToMarkdown([arg, ...body].join("\n")).trim();
				for (const l of inner.split("\n")) out.push(l ? `> ${l}` : ">");
				out.push("");
			} else {
				// Unknown directive: show its name and keep its content readable.
				const inner = rstToMarkdown(body.join("\n")).trim();
				out.push(`> [!abstract] ${rawName}${arg ? ": " + inlineRst(arg) : ""}`);
				if (inner) for (const l of inner.split("\n")) out.push(l ? `> ${l}` : ">");
				out.push("");
			}
			continue;
		}

		// Substitution definitions were collected up front.
		if (/^\s*\.\.\s+\|[^|]+\|\s+[\w-]+::/.test(line)) {
			const { next: after } = takeBlock(lines, i + 1, indentOf(line) + 1);
			i = after;
			continue;
		}

		// Line block: "| text" lines keep their breaks.
		if (/^\s*\|\s/.test(line) || /^\s*\|$/.test(line)) {
			out.push(inlineRst(line.replace(/^\s*\|\s?/, "")) + "  ");
			i++;
			continue;
		}

		// Comment (".." not followed by a directive / target / footnote)
		if (/^\s*\.\.(\s|$)/.test(line) && !/^\s*\.\.\s+(_|\[)/.test(line)) {
			const { next: after } = takeBlock(lines, i + 1, indentOf(line) + 1);
			i = after;
			continue;
		}
		// Hyperlink targets: .. _name: url  -> dropped (links already resolved inline)
		if (/^\s*\.\.\s+_[^:]+:/.test(line)) {
			i++;
			continue;
		}
		// Footnotes: .. [1] text
		const footnote = line.match(/^\s*\.\.\s+\[([\w#*-]+)\]\s*(.*)$/);
		if (footnote) {
			out.push(`[${footnote[1]}]: ${inlineRst(footnote[2])}`);
			i++;
			continue;
		}

		// Field list: :name: value
		const field = line.match(/^:([^:]+):\s*(.*)$/);
		if (field) {
			out.push(`**${field[1]}:** ${inlineRst(field[2])}  `);
			i++;
			continue;
		}

		// Paragraph ending with "::" introduces a literal block.
		if (/::\s*$/.test(line) && line.trim()) {
			// "Text::" -> "Text:", "Text ::" -> "Text", a lone "::" disappears.
			if (line.trim() !== "::") {
				const text = /\s::\s*$/.test(line)
					? line.replace(/\s+::\s*$/, "")
					: line.replace(/::\s*$/, ":");
				out.push(inlineRst(text));
			}
			let j = i + 1;
			while (j < lines.length && lines[j].trim() === "") j++;
			if (j < lines.length && indentOf(lines[j]) > indentOf(line)) {
				const { body, next: after } = takeBlock(lines, j, indentOf(line) + 1);
				out.push("", "```", ...body, "```", "");
				i = after;
				continue;
			}
			i++;
			continue;
		}

		// Grid / simple tables: keep their layout in a code block.
		if (/^\s*\+[-=+]+\+\s*$/.test(line) || /^\s*=+(\s+=+)+\s*$/.test(line)) {
			const table: string[] = [];
			while (i < lines.length && lines[i].trim() !== "") table.push(lines[i++]);
			out.push("```", ...table, "```", "");
			continue;
		}

		// Lists: "#." -> "1.", other bullets pass through.
		const enumerated = line.match(/^(\s*)#\.\s+(.*)$/);
		if (enumerated) {
			out.push(`${enumerated[1]}1. ${inlineRst(enumerated[2])}`);
			i++;
			continue;
		}

		// Block quote (indented paragraph not part of a list)
		if (
			indentOf(line) > 0 &&
			line.trim() &&
			!/^\s*([-*+]|\d+[.)])\s/.test(line) &&
			(out.length === 0 || out[out.length - 1] === "")
		) {
			const { body, next: after } = takeBlock(lines, i, indentOf(line));
			for (const l of rstToMarkdown(body.join("\n")).split("\n")) out.push(l ? `> ${l}` : ">");
			out.push("");
			i = after;
			continue;
		}

		out.push(inlineRst(line));
		i++;
	}
	return out.join("\n");
}
