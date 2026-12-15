import { VIEW_TYPE_ANY_FILE } from "./editor/any-file-view";
import type { ExtensionMapping } from "./extension-registry";

/** What to do with a file whose extension no view handles. */
export type UnknownMode = "ask" | "text" | "system";

export interface AnyFileSettings {
	mappings: ExtensionMapping[];
	unknownMode: UnknownMode;
	syntaxHighlighting: boolean;
	/** Edit .rst files in live preview: markup drawn, raw text on the cursor line. */
	rstLivePreview: boolean;
	lineNumbers: boolean;
	lineWrap: boolean;
}

const DEFAULT_TEXT_EXTENSIONS = [
	"",
	"txt",
	"log",
	"rst",
	"csv",
	"tsv",
	"ini",
	"cfg",
	"conf",
	"toml",
	"yaml",
	"yml",
	"json",
	"xml",
	"env",
	"sh",
	"bat",
	"ps1",
	"py",
	"js",
	"ts",
	"jsx",
	"tsx",
	"css",
	"scss",
	"html",
	"c",
	"h",
	"cpp",
	"hpp",
	"cs",
	"java",
	"go",
	"rs",
	"sql",
	"tex",
	"sty",
	"cls",
	"po",
	"pot",
];

export function defaultSettings(): AnyFileSettings {
	return {
		mappings: DEFAULT_TEXT_EXTENSIONS.map((ext) => ({ ext, view: VIEW_TYPE_ANY_FILE })),
		unknownMode: "ask",
		syntaxHighlighting: true,
		rstLivePreview: true,
		lineNumbers: true,
		lineWrap: false,
	};
}

/** Merge stored data over the defaults, ignoring anything of the wrong shape. */
export function readSettings(data: unknown): AnyFileSettings {
	const settings = defaultSettings();
	if (typeof data !== "object" || data === null) return settings;
	const stored = data as Partial<Record<keyof AnyFileSettings, unknown>>;

	if (Array.isArray(stored.mappings)) {
		settings.mappings = stored.mappings.filter(
			(m): m is ExtensionMapping =>
				typeof m === "object" &&
				m !== null &&
				typeof (m as ExtensionMapping).ext === "string" &&
				typeof (m as ExtensionMapping).view === "string",
		);
	}
	if (stored.unknownMode === "ask" || stored.unknownMode === "text" || stored.unknownMode === "system") {
		settings.unknownMode = stored.unknownMode;
	}
	for (const key of ["syntaxHighlighting", "rstLivePreview", "lineNumbers", "lineWrap"] as const) {
		const value = stored[key];
		if (typeof value === "boolean") settings[key] = value;
	}
	return settings;
}
