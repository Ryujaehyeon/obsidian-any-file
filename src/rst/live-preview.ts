import { EditorState, Extension, RangeSetBuilder, StateField } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate, WidgetType } from "@codemirror/view";

/**
 * "Live preview" for reStructuredText, in the spirit of Obsidian's Markdown editor:
 * titles look like headings, inline markup is drawn instead of shown, directives look
 * like callouts and literal blocks like code blocks. The line(s) under the cursor show
 * their raw source so they can be edited.
 */

type Kind =
	| "text"
	| "title"
	| "adornment"
	| "transition"
	| "directive"
	| "dir-option"
	| "dir-body"
	| "code"
	| "code-head"
	| "comment"
	| "meta"
	| "bullet"
	| "field"
	| "blank";

interface LineInfo {
	kind: Kind;
	level?: number;
	directive?: string;
	/** True for the first / last line of a code or directive body run. */
	first?: boolean;
	last?: boolean;
}

const ADORNMENT = /^([=\-`:'"~^_*+#<>.])\1{2,}\s*$/;
const DIRECTIVE = /^(\s*)\.\.\s+([\w:-]+)::(.*)$/;
const CODE_DIRECTIVES = new Set(["code-block", "code", "sourcecode", "highlight", "literalinclude", "math"]);
const CALLOUT_COLOURS: Record<string, string> = {
	note: "var(--callout-default)",
	seealso: "var(--callout-default)",
	tip: "var(--callout-tip)",
	hint: "var(--callout-tip)",
	important: "var(--callout-important)",
	warning: "var(--callout-warning)",
	caution: "var(--callout-warning)",
	attention: "var(--callout-warning)",
	danger: "var(--callout-fail)",
	error: "var(--callout-fail)",
	todo: "var(--callout-todo)",
	deprecated: "var(--callout-warning)",
};

const indentOf = (s: string): number => s.length - s.trimStart().length;

/** Classify every line once per document change; decorations are cheap after that. */
function classify(state: EditorState): LineInfo[] {
	const doc = state.doc;
	const n = doc.lines;
	const text = (i: number): string => (i >= 1 && i <= n ? doc.line(i).text : "");
	const info: LineInfo[] = [];
	const levels: string[] = [];
	const level = (key: string): number => {
		let k = levels.indexOf(key);
		if (k < 0) k = levels.push(key) - 1;
		return Math.min(k + 1, 6);
	};

	const markBlock = (start: number, minIndent: number, kind: Kind): number => {
		let i = start;
		let lastContent = start - 1;
		while (i <= n && (text(i).trim() === "" || indentOf(text(i)) >= minIndent)) {
			if (text(i).trim() !== "") lastContent = i;
			i++;
		}
		for (let k = start; k <= lastContent; k++)
			info[k] = { kind, first: k === start, last: k === lastContent };
		// Blank lines inside a block belong to it (so code blocks do not break up).
		return lastContent + 1;
	};

	let i = 1;
	while (i <= n) {
		const line = text(i);
		const next = text(i + 1);
		if (line.trim() === "") {
			info[i++] = { kind: "blank" };
			continue;
		}
		if (ADORNMENT.test(line) && ADORNMENT.test(text(i + 2)) && next.trim() && !ADORNMENT.test(next)) {
			const lv = level("over" + line.trim()[0]);
			info[i] = { kind: "adornment" };
			info[i + 1] = { kind: "title", level: lv };
			info[i + 2] = { kind: "adornment" };
			i += 3;
			continue;
		}
		if (
			indentOf(line) === 0 &&
			!ADORNMENT.test(line) &&
			ADORNMENT.test(next) &&
			next.trim().length >= Math.min(line.trim().length, 3)
		) {
			info[i] = { kind: "title", level: level(next.trim()[0]) };
			info[i + 1] = { kind: "adornment" };
			i += 2;
			continue;
		}
		if (ADORNMENT.test(line)) {
			info[i++] = { kind: "transition" };
			continue;
		}
		const dir = line.match(DIRECTIVE);
		if (dir && !/^\s*\.\.\s+\|/.test(line)) {
			const name = dir[2].toLowerCase().replace(/^\w+:/, "");
			info[i] = { kind: CODE_DIRECTIVES.has(name) ? "code-head" : "directive", directive: name };
			let j = i + 1;
			while (j <= n && /^\s+:[\w-]+:/.test(text(j))) info[j++] = { kind: "dir-option" };
			i = markBlock(j, dir[1].length + 1, CODE_DIRECTIVES.has(name) ? "code" : "dir-body");
			if (CODE_DIRECTIVES.has(name) && info[j]) info[j].first = false;
			if (!CODE_DIRECTIVES.has(name)) {
				for (let k = j; k < i; k++) if (info[k]) info[k].directive = name;
			}
			continue;
		}
		if (/^\s*\.\.\s+(\||_|\[)/.test(line)) {
			info[i] = { kind: "meta" };
			i = markBlock(i + 1, indentOf(line) + 1, "meta");
			continue;
		}
		if (/^\s*\.\.(\s|$)/.test(line)) {
			info[i] = { kind: "comment" };
			i = markBlock(i + 1, indentOf(line) + 1, "comment");
			continue;
		}
		if (/::\s*$/.test(line)) {
			info[i] = { kind: /^\s*([-*+]|\d+\.|#\.)\s/.test(line) ? "bullet" : "text" };
			let j = i + 1;
			while (j <= n && text(j).trim() === "") info[j++] = { kind: "blank" };
			if (j <= n && indentOf(text(j)) > indentOf(line)) {
				i = markBlock(j, indentOf(line) + 1, "code");
				continue;
			}
			i++;
			continue;
		}
		if (/^\s*([-*+]|\d+\.|#\.)\s/.test(line)) {
			info[i++] = { kind: "bullet" };
			continue;
		}
		if (/^:[^:]+:/.test(line)) {
			info[i++] = { kind: "field" };
			continue;
		}
		info[i++] = { kind: "text" };
	}
	for (let k = 1; k <= n; k++) if (!info[k]) info[k] = { kind: "text" };
	return info;
}

const linesField = StateField.define<LineInfo[]>({
	create: classify,
	update: (value, tr) => (tr.docChanged ? classify(tr.state) : value),
});

class BulletWidget extends WidgetType {
	override toDOM(): HTMLElement {
		return createSpan({ cls: "af-bullet", text: "•" });
	}
	override eq(): boolean {
		return true;
	}
}
const bullet = new BulletWidget();

const hide = Decoration.replace({});
const mark = (cls: string, attrs?: Record<string, string>) =>
	Decoration.mark({ class: cls, attributes: attrs });
const lineDeco = (cls: string, attrs?: Record<string, string>) =>
	Decoration.line({ class: cls, attributes: attrs });

interface Span {
	from: number;
	to: number;
	deco: Decoration;
}

/** Inline markup on one line. Raw lines keep their markers but still get the styling. */
function inlineSpans(text: string, offset: number, raw: boolean): Span[] {
	const spans: Span[] = [];
	// Line block "| text": the bar only marks a hard line break.
	const bar = text.match(/^(\s*)\|( |$)/);
	if (bar && !raw) spans.push({ from: offset + bar[1].length, to: offset + bar[0].length, deco: hide });
	const add = (from: number, to: number, deco: Decoration) => {
		if (to > from) spans.push({ from: offset + from, to: offset + to, deco });
	};
	const rules: { re: RegExp; apply: (m: RegExpExecArray) => void }[] = [
		{
			// `text <url>`_
			re: /`([^`<]+?)\s*<([^>`]+)>`_{1,2}/g,
			apply: (m) => {
				const s = m.index;
				const textEnd = s + 1 + m[1].length;
				if (!raw) {
					add(s, s + 1, hide);
					add(textEnd, s + m[0].length, hide);
				}
				add(s + 1, textEnd, mark("af-link", { "data-href": m[2].trim() }));
			},
		},
		{
			// `<url>`_
			re: /`<([^>`]+)>`_{1,2}/g,
			apply: (m) => {
				const s = m.index;
				if (!raw) {
					add(s, s + 2, hide);
					add(s + 2 + m[1].length, s + m[0].length, hide);
				}
				add(s + 2, s + 2 + m[1].length, mark("af-link", { "data-href": m[1] }));
			},
		},
		{
			// :role:`text`
			re: /:[\w:+-]+:`([^`]+)`/g,
			apply: (m) => {
				const s = m.index;
				const open = m[0].indexOf("`") + 1;
				if (!raw) {
					add(s, s + open, hide);
					add(s + m[0].length - 1, s + m[0].length, hide);
				}
				add(s + open, s + m[0].length - 1, mark("af-code"));
			},
		},
		{
			re: /``([^`]+)``/g,
			apply: (m) => {
				const s = m.index;
				if (!raw) {
					add(s, s + 2, hide);
					add(s + m[0].length - 2, s + m[0].length, hide);
				}
				add(s + 2, s + m[0].length - 2, mark("af-code"));
			},
		},
		{
			re: /\*\*([^*]+)\*\*/g,
			apply: (m) => {
				const s = m.index;
				if (!raw) {
					add(s, s + 2, hide);
					add(s + m[0].length - 2, s + m[0].length, hide);
				}
				add(s + 2, s + m[0].length - 2, mark("af-strong"));
			},
		},
		{
			re: /(^|[^*\w])\*([^*\s][^*]*?)\*(?!\*)/g,
			apply: (m) => {
				const s = m.index + m[1].length;
				const len = m[0].length - m[1].length;
				if (!raw) {
					add(s, s + 1, hide);
					add(s + len - 1, s + len, hide);
				}
				add(s + 1, s + len - 1, mark("af-em"));
			},
		},
		{
			// |substitution| reference
			re: /\|([^|\s][^|]*)\|(_{0,2})/g,
			apply: (m) => {
				const s = m.index;
				if (!raw) {
					add(s, s + 1, hide);
					add(s + 1 + m[1].length, s + m[0].length, hide);
				}
				add(s + 1, s + 1 + m[1].length, mark("af-subst"));
			},
		},
		{
			re: /https?:\/\/[^\s<>`]+[^\s<>`.,;:!?)]/g,
			apply: (m) => add(m.index, m.index + m[0].length, mark("af-link", { "data-href": m[0] })),
		},
	];
	const taken: [number, number][] = [];
	for (const rule of rules) {
		rule.re.lastIndex = 0;
		let m: RegExpExecArray | null;
		while ((m = rule.re.exec(text))) {
			const start = m.index;
			const end = start + m[0].length;
			if (taken.some(([a, b]) => start < b && end > a)) continue;
			taken.push([start, end]);
			rule.apply(m);
		}
	}
	return spans;
}

function buildDecorations(view: EditorView): DecorationSet {
	const state = view.state;
	const info = state.field(linesField);
	const doc = state.doc;
	const focused = view.hasFocus;
	const activeLines = new Set<number>();
	if (focused) {
		for (const r of state.selection.ranges) {
			const a = doc.lineAt(r.from).number;
			const b = doc.lineAt(r.to).number;
			for (let k = a; k <= b; k++) activeLines.add(k);
		}
	}
	// A title and its adornment are edited together.
	for (const k of [...activeLines]) {
		if (info[k]?.kind === "title") {
			if (info[k + 1]?.kind === "adornment") activeLines.add(k + 1);
			if (info[k - 1]?.kind === "adornment") activeLines.add(k - 1);
		}
		if (info[k]?.kind === "adornment") {
			if (info[k - 1]?.kind === "title") activeLines.add(k - 1);
			if (info[k + 1]?.kind === "title") activeLines.add(k + 1);
		}
	}

	const spans: Span[] = [];
	for (const { from, to } of view.visibleRanges) {
		let pos = from;
		while (pos <= to) {
			const line = doc.lineAt(pos);
			const li = info[line.number] ?? { kind: "text" };
			const raw = activeLines.has(line.number);
			const at = (cls: string, attrs?: Record<string, string>) =>
				spans.push({ from: line.from, to: line.from, deco: lineDeco(cls, attrs) });
			if (raw) at("af-raw-line");

			switch (li.kind) {
				case "title":
					at(`af-title af-h${li.level ?? 1}`);
					spans.push(...inlineSpans(line.text, line.from, raw));
					break;
				case "adornment":
					at(raw ? "af-adornment af-raw" : "af-adornment");
					break;
				case "transition":
					at("af-transition");
					break;
				case "directive": {
					const name = li.directive ?? "";
					const colour = CALLOUT_COLOURS[name] ?? "var(--callout-quote)";
					at("af-directive af-callout-line af-callout-first", { style: `--af-callout: ${colour}` });
					if (!raw) {
						const m = line.text.match(/^(\s*\.\.\s+)([\w:-]+)(::\s*)/);
						if (m) {
							spans.push({ from: line.from, to: line.from + m[1].length, deco: hide });
							spans.push({
								from: line.from + m[1].length,
								to: line.from + m[1].length + m[2].length,
								deco: mark("af-directive-name"),
							});
							spans.push({
								from: line.from + m[1].length + m[2].length,
								to: line.from + m[0].length,
								deco: hide,
							});
						}
					}
					break;
				}
				case "dir-option":
					at("af-meta-line af-callout-line", { style: `--af-callout: var(--callout-quote)` });
					break;
				case "dir-body": {
					const colour = CALLOUT_COLOURS[li.directive ?? ""] ?? "var(--callout-quote)";
					at(`af-callout-line${li.last ? " af-callout-last" : ""}`, {
						style: `--af-callout: ${colour}`,
					});
					spans.push(...inlineSpans(line.text, line.from, raw));
					break;
				}
				case "code-head": {
					at("af-codeblock af-codeblock-first af-code-head");
					if (!raw) {
						const m = line.text.match(/^(\s*\.\.\s+[\w:-]+::\s*)(.*)$/);
						if (m) spans.push({ from: line.from, to: line.from + m[1].length, deco: hide });
					}
					break;
				}
				case "code":
					at(
						`af-codeblock${li.first ? " af-codeblock-first" : ""}${li.last ? " af-codeblock-last" : ""}`,
					);
					break;
				case "comment":
				case "meta":
					at("af-meta-line");
					break;
				case "bullet": {
					const m = line.text.match(/^(\s*)([-*+])(\s)/);
					if (m && !raw) {
						spans.push({
							from: line.from + m[1].length,
							to: line.from + m[1].length + 1,
							deco: Decoration.replace({ widget: bullet }),
						});
					}
					spans.push(...inlineSpans(line.text, line.from, raw));
					break;
				}
				case "field": {
					const m = line.text.match(/^:([^:]+):/);
					if (m) {
						if (!raw) spans.push({ from: line.from, to: line.from + 1, deco: hide });
						spans.push({
							from: line.from + 1,
							to: line.from + 1 + m[1].length,
							deco: mark("af-strong"),
						});
					}
					const skip = m ? m[0].length : 0;
					spans.push(...inlineSpans(line.text.slice(skip), line.from + skip, raw));
					break;
				}
				case "text":
					spans.push(...inlineSpans(line.text, line.from, raw));
					break;
			}
			pos = line.to + 1;
		}
	}

	spans.sort((a, b) => a.from - b.from || a.deco.startSide - b.deco.startSide);
	const builder = new RangeSetBuilder<Decoration>();
	for (const s of spans) builder.add(s.from, s.to, s.deco);
	return builder.finish();
}

const livePlugin = ViewPlugin.fromClass(
	class {
		decorations: DecorationSet;
		constructor(view: EditorView) {
			this.decorations = buildDecorations(view);
		}
		update(u: ViewUpdate) {
			if (u.docChanged || u.selectionSet || u.viewportChanged || u.focusChanged) {
				this.decorations = buildDecorations(u.view);
			}
		}
	},
	{
		decorations: (v) => v.decorations,
		eventHandlers: {
			mousedown(e: MouseEvent) {
				const link = (e.target as HTMLElement).closest<HTMLElement>(".af-link");
				const href = link?.dataset.href;
				if (!href || !/^[a-z]+:\/\//i.test(href)) return false;
				// Like Obsidian: a click on a rendered link opens it; Ctrl/Cmd+click on raw text too.
				if (link.closest(".af-raw-line") && !(e.ctrlKey || e.metaKey)) return false;
				e.preventDefault();
				window.open(href);
				return true;
			},
		},
	},
);

export const rstLivePreview: Extension = [
	linesField,
	livePlugin,
	EditorView.editorAttributes.of({ class: "af-live" }),
];
