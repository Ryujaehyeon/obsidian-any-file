import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { indentUnit } from "@codemirror/language";
import { openSearchPanel, search, searchKeymap } from "@codemirror/search";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import {
	EditorView,
	drawSelection,
	highlightActiveLine,
	highlightActiveLineGutter,
	keymap,
	lineNumbers,
} from "@codemirror/view";
import { Component, MarkdownRenderer, Menu, TextFileView, type WorkspaceLeaf, setIcon } from "obsidian";
import { rstLivePreview } from "../rst/live-preview";
import { rstToMarkdown } from "../rst/to-markdown";
import type { AnyFileSettings } from "../settings";
import { LANGUAGE_NAMES, detectLanguage, languageExtension, obsidianHighlighting } from "./languages";

export const VIEW_TYPE_ANY_FILE = "any-file-view";

/** Extensions that have a reading view, the way Markdown notes do. */
const READABLE_EXTENSIONS = new Set(["rst", "html", "htm"]);

/**
 * A CodeMirror 6 editor for files Obsidian cannot open itself: syntax colours by
 * file type, live preview for reStructuredText and a reading view for rst and html.
 */
export class AnyFileView extends TextFileView {
	private readonly editor: EditorView;
	private readonly editorWrapEl: HTMLElement;
	private readonly readingEl: HTMLElement;
	private readonly languageButtonEl: HTMLElement;
	private readonly modeButtonEl: HTMLElement;
	private readonly optionsCompartment = new Compartment();
	private readonly languageCompartment = new Compartment();

	/** Set while the file's text is being loaded, so loading does not count as an edit. */
	private loadingData = false;
	/** Language chosen from the menu; null means detect it from the file name. */
	private languageOverride: string | null = null;
	/** Live preview switched for this file; null means follow the setting. */
	private livePreviewOverride: boolean | null = null;
	private reading = false;
	private readingComponent: Component | null = null;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly getSettings: () => AnyFileSettings,
	) {
		super(leaf);
		// Header buttons first: building the editor state labels the language button.
		this.languageButtonEl = this.addAction("code-2", "Syntax highlighting", (event) =>
			this.showLanguageMenu(event),
		);
		this.modeButtonEl = this.addAction("book-open", "Current view: editing", () =>
			this.setReading(!this.reading),
		);
		this.modeButtonEl.hide();

		this.contentEl.addClass("af-view");
		// CodeMirror sets `display: flex !important` on .cm-editor, so a wrapper is hidden instead.
		this.editorWrapEl = this.contentEl.createDiv({ cls: "af-editor-wrap" });
		this.editor = new EditorView({ state: this.createState(""), parent: this.editorWrapEl });
		this.readingEl = this.contentEl.createDiv({ cls: "af-reading" });
		this.readingEl.hide();
	}

	override getViewType(): string {
		return VIEW_TYPE_ANY_FILE;
	}

	override getDisplayText(): string {
		return this.file?.name ?? "Any File";
	}

	override getIcon(): string {
		return "file-code-2";
	}

	override getViewData(): string {
		return this.editor.state.doc.toString();
	}

	override setViewData(data: string, clear: boolean): void {
		this.loadingData = true;
		try {
			if (clear) {
				// A different file: start fresh so undo history does not leak between files.
				this.languageOverride = null;
				this.livePreviewOverride = null;
				this.editor.setState(this.createState(data));
				this.modeButtonEl.toggle(this.isReadable);
				this.setReading(this.isReadable && this.app.vault.getConfig("defaultViewMode") === "preview");
			} else if (data !== this.getViewData()) {
				// The file changed on disk.
				this.editor.dispatch({
					changes: { from: 0, to: this.editor.state.doc.length, insert: data },
				});
				if (this.reading) this.renderReadingView();
			}
		} finally {
			this.loadingData = false;
		}
	}

	override clear(): void {
		this.loadingData = true;
		try {
			this.editor.setState(this.createState(""));
		} finally {
			this.loadingData = false;
		}
	}

	override async onClose(): Promise<void> {
		this.readingComponent?.unload();
		this.editor.destroy();
		await super.onClose();
	}

	/** The language in effect, or null for plain text. */
	get language(): string | null {
		if (!this.getSettings().syntaxHighlighting) return null;
		return this.languageOverride ?? detectLanguage(this.file);
	}

	get isReadable(): boolean {
		return READABLE_EXTENSIONS.has(this.file?.extension ?? "");
	}

	get isReading(): boolean {
		return this.reading;
	}

	get isLivePreview(): boolean {
		return (
			this.file?.extension === "rst" && (this.livePreviewOverride ?? this.getSettings().rstLivePreview)
		);
	}

	get isRst(): boolean {
		return this.file?.extension === "rst";
	}

	setLivePreview(on: boolean): void {
		this.livePreviewOverride = on;
		this.refreshOptions();
	}

	/** Re-apply settings that changed (line numbers, wrapping, highlighting). */
	refreshOptions(): void {
		this.editor.dispatch({
			effects: [
				this.optionsCompartment.reconfigure(this.optionExtensions()),
				this.languageCompartment.reconfigure(this.languageExtensions()),
			],
		});
	}

	/** Switch between the source editor and a reading view rendered like a note. */
	setReading(on: boolean): void {
		this.reading = on && this.isReadable;
		this.readingComponent?.unload();
		this.readingComponent = null;
		this.readingEl.empty();
		if (this.reading) this.renderReadingView();

		this.readingEl.toggle(this.reading);
		this.editorWrapEl.toggle(!this.reading);
		setIcon(this.modeButtonEl, this.reading ? "pencil" : "book-open");
		this.modeButtonEl.setAttr(
			"aria-label",
			this.reading ? "Current view: reading\nClick to edit" : "Current view: editing\nClick to read",
		);
		if (!this.reading) this.editor.focus();
	}

	/** Put the cursor at the start of a 0-based line and scroll it into view. */
	goToLine(line: number): void {
		const { doc } = this.editor.state;
		const pos = doc.line(Math.min(Math.max(line + 1, 1), doc.lines)).from;
		this.editor.dispatch({
			selection: { anchor: pos },
			effects: EditorView.scrollIntoView(pos, { y: "center" }),
		});
		this.editor.focus();
	}

	openFind(): void {
		openSearchPanel(this.editor);
	}

	focusEditor(): void {
		this.editor.focus();
	}

	private createState(doc: string): EditorState {
		return EditorState.create({
			doc,
			extensions: [
				history(),
				drawSelection(),
				highlightActiveLine(),
				search({ top: true }),
				EditorState.tabSize.of(4),
				// Real tab characters: Makefiles break with spaces.
				indentUnit.of("\t"),
				keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap, indentWithTab]),
				this.optionsCompartment.of(this.optionExtensions()),
				this.languageCompartment.of(this.languageExtensions()),
				EditorView.updateListener.of((update) => {
					if (update.docChanged && !this.loadingData) this.requestSave();
				}),
			],
		});
	}

	private optionExtensions(): Extension[] {
		const settings = this.getSettings();
		const live = this.isLivePreview;
		const extensions: Extension[] = [];
		if (settings.lineNumbers && !live) extensions.push(lineNumbers(), highlightActiveLineGutter());
		if (settings.lineWrap || live) extensions.push(EditorView.lineWrapping);
		return extensions;
	}

	private languageExtensions(): Extension {
		if (this.isLivePreview) {
			this.languageButtonEl.setAttr("aria-label", "Live preview (reStructuredText)");
			return rstLivePreview;
		}
		const name = this.language;
		this.languageButtonEl.setAttr("aria-label", `Syntax highlighting: ${name ?? "plain text"}`);
		return name ? [languageExtension(name), obsidianHighlighting] : [];
	}

	private setLanguage(name: string | null): void {
		this.languageOverride = name;
		this.livePreviewOverride = name === null ? null : false;
		this.refreshOptions();
	}

	private showLanguageMenu(event: MouseEvent): void {
		const menu = new Menu();
		const detected = detectLanguage(this.file);
		if (this.isRst) {
			menu.addItem((item) =>
				item
					.setTitle("Live preview")
					.setChecked(this.isLivePreview)
					.onClick(() => this.setLivePreview(true)),
			);
		}
		menu.addItem((item) =>
			item
				.setTitle(detected ? `Auto (${detected})` : "Auto")
				.setChecked(!this.isLivePreview && this.languageOverride === null)
				.onClick(() => {
					this.setLanguage(null);
					if (this.isRst) this.setLivePreview(false);
				}),
		);
		menu.addItem((item) =>
			item
				.setTitle("Plain text")
				.setChecked(this.languageOverride === "")
				.onClick(() => this.setLanguage("")),
		);
		menu.addSeparator();
		for (const name of LANGUAGE_NAMES) {
			menu.addItem((item) =>
				item
					.setTitle(name)
					.setChecked(!this.isLivePreview && this.languageOverride === name)
					.onClick(() => this.setLanguage(name)),
			);
		}
		menu.showAtMouseEvent(event);
	}

	private renderReadingView(): void {
		const file = this.file;
		if (!file) return;
		this.readingComponent?.unload();
		this.readingEl.empty();
		const sizer = this.readingEl
			.createDiv({ cls: "markdown-preview-view markdown-rendered af-reading-view" })
			.createDiv({ cls: "markdown-preview-sizer markdown-preview-section" });
		this.readingComponent = new Component();
		this.readingComponent.load();
		void MarkdownRenderer.render(
			this.app,
			this.toMarkdown(this.getViewData()),
			sizer,
			file.path,
			this.readingComponent,
		);
	}

	private toMarkdown(source: string): string {
		if (this.isRst) return rstToMarkdown(source);
		// HTML: Obsidian's renderer shows inline HTML the way it does inside a note.
		const body = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(source)?.[1] ?? source;
		return body.replace(/<script[\s\S]*?<\/script>/gi, "");
	}
}
