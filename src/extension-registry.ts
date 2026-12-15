import { around } from "monkey-around";
import type { App } from "obsidian";

/** One row of the extension table: files with `ext` open in view type `view`. */
export interface ExtensionMapping {
	ext: string;
	view: string;
}

export type MappingStatus =
	| { kind: "active" }
	| { kind: "conflict"; owner: string }
	| { kind: "missing-view" }
	| { kind: "duplicate" }
	| { kind: "protected" };

/**
 * Extensions that are binary in practice. They are never opened as text and never
 * trigger the "unknown extension" prompt: they keep going to the system's app.
 */
export const BINARY_EXTENSIONS: ReadonlySet<string> = new Set([
	"7z",
	"a",
	"aac",
	"ai",
	"apk",
	"avi",
	"bin",
	"bmp",
	"bz2",
	"class",
	"dat",
	"db",
	"deb",
	"dll",
	"dmg",
	"doc",
	"docx",
	"dylib",
	"eot",
	"exe",
	"flac",
	"gif",
	"gz",
	"heic",
	"ico",
	"inv",
	"iso",
	"jar",
	"jpeg",
	"jpg",
	"lib",
	"m4a",
	"m4v",
	"mkv",
	"mo",
	"mov",
	"mp3",
	"mp4",
	"msi",
	"o",
	"obj",
	"odp",
	"ods",
	"odt",
	"ogg",
	"otf",
	"pdb",
	"pdf",
	"png",
	"ppt",
	"pptx",
	"psd",
	"pyc",
	"rar",
	"rpm",
	"so",
	"sqlite",
	"tar",
	"tgz",
	"tif",
	"tiff",
	"ttf",
	"wav",
	"webm",
	"webp",
	"woff",
	"woff2",
	"xls",
	"xlsx",
	"xz",
	"zip",
	"zst",
]);

export function normalizeExtension(raw: string): string {
	return raw.trim().replace(/^\.+/, "").toLowerCase();
}

function statusKey(ext: string, view: string): string {
	return `${ext}\u0000${view}`;
}

/**
 * Owns every change this plugin makes to Obsidian's view registry, so applying,
 * re-applying and unloading undo exactly what was done and nothing else.
 */
export class ExtensionRegistry {
	/** ext -> view type, only for registrations this plugin made. */
	private readonly owned = new Map<string, string>();
	private readonly statuses = new Map<string, MappingStatus>();

	constructor(private readonly app: App) {}

	/** View types that are registered right now, for the settings dropdown. */
	availableViewTypes(): string[] {
		return Object.keys(this.app.viewRegistry.viewByType).sort();
	}

	/** True when no view, ours or anyone's, handles this extension. */
	isUnknown(extension: string): boolean {
		return !Object.hasOwn(this.app.viewRegistry.typeByExtension, extension);
	}

	statusOf(mapping: ExtensionMapping): MappingStatus | undefined {
		return this.statuses.get(statusKey(normalizeExtension(mapping.ext), mapping.view));
	}

	apply(mappings: readonly ExtensionMapping[]): void {
		this.release();
		this.statuses.clear();
		const registry = this.app.viewRegistry;
		const seen = new Set<string>();

		for (const mapping of mappings) {
			const ext = normalizeExtension(mapping.ext);
			const key = statusKey(ext, mapping.view);
			if (ext === "md") {
				// Never take .md away from Obsidian.
				this.statuses.set(key, { kind: "protected" });
			} else if (seen.has(ext)) {
				this.statuses.set(key, { kind: "duplicate" });
			} else if (!Object.hasOwn(registry.viewByType, mapping.view)) {
				seen.add(ext);
				this.statuses.set(key, { kind: "missing-view" });
			} else if (Object.hasOwn(registry.typeByExtension, ext)) {
				seen.add(ext);
				this.statuses.set(key, { kind: "conflict", owner: registry.typeByExtension[ext] ?? "?" });
			} else {
				seen.add(ext);
				registry.registerExtensions([ext], mapping.view);
				this.owned.set(ext, mapping.view);
				this.statuses.set(key, { kind: "active" });
			}
		}
	}

	/** Undo our registrations, leaving anything another plugin changed since alone. */
	release(): void {
		const registry = this.app.viewRegistry;
		const mine = [...this.owned]
			.filter(([ext, view]) => registry.typeByExtension[ext] === view)
			.map(([ext]) => ext);
		if (mine.length > 0) registry.unregisterExtensions(mine);
		this.owned.clear();
	}

	/**
	 * When no view is registered for an extension, `WorkspaceLeaf.openFile` hands the
	 * file to the operating system. This wraps the lookup so that, while `isEnabled()`,
	 * unknown non-binary extensions open in `viewType` instead. Extensions that have a
	 * view are never affected. Returns the function that removes the wrapper.
	 */
	openUnknownExtensionsIn(viewType: string, isEnabled: () => boolean): () => void {
		const registry = this.app.viewRegistry;
		return around(registry, {
			getTypeByExtension:
				(next) =>
				(extension: string): string | undefined => {
					const type = next.call(registry, extension);
					if (type !== undefined || !isEnabled() || BINARY_EXTENSIONS.has(extension)) return type;
					return viewType;
				},
		});
	}
}
