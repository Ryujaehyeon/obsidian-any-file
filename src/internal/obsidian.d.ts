/**
 * Parts of Obsidian's runtime that are not in the public API but that this plugin
 * relies on. Keeping them in one place makes it obvious what could break when
 * Obsidian changes.
 */
import "obsidian";

declare module "obsidian" {
	interface ViewRegistry {
		/** extension (lower case, "" for none) -> view type */
		typeByExtension: Record<string, string>;
		/** view type -> view constructor */
		viewByType: Record<string, unknown>;
		getTypeByExtension(extension: string): string | undefined;
		registerExtensions(extensions: string[], viewType: string): void;
		unregisterExtensions(extensions: string[]): void;
	}

	interface App {
		viewRegistry: ViewRegistry;
		/**
		 * Hands a vault path to the operating system. `WorkspaceLeaf.openFile` calls it
		 * with no second argument when no view can open a file; the "Open in default
		 * app" menu item passes `true`.
		 */
		openWithDefaultApp(path: string, explicit?: boolean): Promise<void>;
	}

	interface Vault {
		getConfig(key: "defaultViewMode"): "source" | "preview" | undefined;
	}
}
