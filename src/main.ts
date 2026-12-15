import { around } from "monkey-around";
import { type Menu, Plugin, type TAbstractFile, TFile, type WorkspaceLeaf } from "obsidian";
import { AnyFileView, VIEW_TYPE_ANY_FILE } from "./editor/any-file-view";
import { BINARY_EXTENSIONS, ExtensionRegistry } from "./extension-registry";
import { type AnyFileSettings, readSettings } from "./settings";
import { ChangeExtensionModal } from "./ui/change-extension-modal";
import { AnyFileSettingTab } from "./ui/settings-tab";
import { UnknownExtensionModal } from "./ui/unknown-extension-modal";

export default class AnyFilePlugin extends Plugin {
	settings: AnyFileSettings = readSettings(null);
	registry!: ExtensionRegistry;

	override async onload(): Promise<void> {
		this.settings = readSettings(await this.loadData());
		this.registry = new ExtensionRegistry(this.app);

		this.registerView(VIEW_TYPE_ANY_FILE, (leaf) => new AnyFileView(leaf, () => this.settings));
		this.register(
			this.registry.openUnknownExtensionsIn(
				VIEW_TYPE_ANY_FILE,
				() => this.settings.unknownMode === "text",
			),
		);
		this.register(this.askBeforeOpeningUnknownFiles());
		this.register(() => this.registry.release());
		this.registry.apply(this.settings.mappings);
		// Views from other plugins may register after this one: apply again once all are loaded.
		this.app.workspace.onLayoutReady(() => this.registry.apply(this.settings.mappings));

		this.addSettingTab(new AnyFileSettingTab(this));
		this.registerCommands();
		this.registerEvent(
			this.app.workspace.on("file-menu", (menu, file) => this.addFileMenuItems(menu, file)),
		);
	}

	/** Save a change to the settings and apply it everywhere. */
	async updateSettings(patch: Partial<AnyFileSettings>): Promise<void> {
		this.settings = { ...this.settings, ...patch };
		await this.saveData(this.settings);
		if (patch.mappings) this.registry.apply(this.settings.mappings);
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_ANY_FILE)) {
			if (leaf.view instanceof AnyFileView) leaf.view.refreshOptions();
		}
	}

	private registerCommands(): void {
		this.addCommand({
			id: "open-as-text",
			name: "Open current file as text",
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file) return false;
				if (!checking) void this.openAsText(file, this.app.workspace.getLeaf(false));
				return true;
			},
		});
		this.addCommand({
			id: "toggle-reading-view",
			name: "Toggle reading view",
			checkCallback: (checking) => {
				const view = this.app.workspace.getActiveViewOfType(AnyFileView);
				if (!view?.isReadable) return false;
				if (!checking) view.setReading(!view.isReading);
				return true;
			},
		});
		this.addCommand({
			id: "toggle-live-preview",
			name: "Toggle live preview and source mode",
			checkCallback: (checking) => {
				const view = this.app.workspace.getActiveViewOfType(AnyFileView);
				if (!view?.isRst) return false;
				if (!checking) view.setLivePreview(!view.isLivePreview);
				return true;
			},
		});
		this.addCommand({
			id: "find-in-file",
			name: "Find in file",
			checkCallback: (checking) => {
				const view = this.app.workspace.getActiveViewOfType(AnyFileView);
				if (!view) return false;
				if (!checking) view.openFind();
				return true;
			},
		});
		this.addCommand({
			id: "change-extension",
			name: "Change extension of current file",
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file) return false;
				if (!checking) new ChangeExtensionModal(this.app, file).open();
				return true;
			},
		});
	}

	private addFileMenuItems(menu: Menu, file: TAbstractFile): void {
		if (!(file instanceof TFile)) return;
		menu.addItem((item) =>
			item
				.setTitle("Open as text")
				.setIcon("file-code-2")
				.onClick(() => void this.openAsText(file, this.app.workspace.getLeaf("tab"))),
		);
		menu.addItem((item) =>
			item
				.setTitle("Change extension")
				.setIcon("pencil")
				.onClick(() => new ChangeExtensionModal(this.app, file).open()),
		);
	}

	private async openAsText(file: TFile, leaf: WorkspaceLeaf): Promise<void> {
		await leaf.setViewState({ type: VIEW_TYPE_ANY_FILE, state: { file: file.path }, active: true });
		if (leaf.view instanceof AnyFileView) leaf.view.focusEditor();
	}

	/**
	 * In "ask" mode, catch the moment Obsidian is about to hand a vault file to the
	 * operating system and ask first. `WorkspaceLeaf.openFile` calls
	 * `app.openWithDefaultApp(path)` with no second argument when no view fits; the
	 * explicit "Open in default app" menu item passes `true` and is left alone.
	 */
	private askBeforeOpeningUnknownFiles(): () => void {
		return around(this.app, {
			openWithDefaultApp:
				(next) =>
				async (path: string, explicit?: boolean): Promise<void> => {
					const file = this.app.vault.getAbstractFileByPath(path);
					const shouldAsk =
						!explicit &&
						this.settings.unknownMode === "ask" &&
						file instanceof TFile &&
						!BINARY_EXTENSIONS.has(file.extension) &&
						this.registry.isUnknown(file.extension);
					if (!shouldAsk) return next.call(this.app, path, explicit);

					new UnknownExtensionModal(this.app, file, async (choice) => {
						if (choice === "system") return next.call(this.app, path, explicit);
						await this.updateSettings({
							mappings: [
								...this.settings.mappings,
								{ ext: file.extension, view: VIEW_TYPE_ANY_FILE },
							],
						});
						await this.app.workspace.getLeaf(false).openFile(file);
					}).open();
				},
		});
	}
}
