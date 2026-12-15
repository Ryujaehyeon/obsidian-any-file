import { PluginSettingTab, type Setting, type SettingDefinitionItem } from "obsidian";
import { VIEW_TYPE_ANY_FILE } from "../editor/any-file-view";
import { type ExtensionMapping, type MappingStatus, normalizeExtension } from "../extension-registry";
import type AnyFilePlugin from "../main";
import { type AnyFileSettings, defaultSettings } from "../settings";

function describeStatus(status: MappingStatus | undefined): { text: string; cls?: string } {
	switch (status?.kind) {
		case "active":
			return { text: "Active", cls: "af-ok" };
		case "conflict":
			return { text: `Already opened by "${status.owner}"`, cls: "af-warn" };
		case "missing-view":
			return { text: "View not available", cls: "af-warn" };
		case "duplicate":
			return { text: "Duplicate, ignored", cls: "af-warn" };
		case "protected":
			return { text: ".md always stays with Obsidian", cls: "af-warn" };
		case undefined:
			return { text: "" };
	}
}

export class AnyFileSettingTab extends PluginSettingTab {
	constructor(private readonly plugin: AnyFilePlugin) {
		super(plugin.app, plugin);
	}

	override getSettingDefinitions(): SettingDefinitionItem[] {
		const { settings } = this.plugin;
		return [
			{
				type: "group",
				heading: "Opening files",
				items: [
					{
						name: "Unknown extensions",
						desc:
							"What to do when no view opens a file's extension (for example .sty). " +
							"Known binary types such as zip, docx and fonts always open in the default app.",
						control: {
							type: "dropdown",
							key: "unknownMode",
							options: {
								ask: "Ask each time",
								text: "Open as text",
								system: "Open in default app",
							},
						},
					},
				],
			},
			{
				type: "group",
				heading: "Editor",
				items: [
					{
						name: "Syntax highlighting",
						desc: "Colour code by file type. Use the code button in a file's header to pick another language.",
						control: { type: "toggle", key: "syntaxHighlighting" },
					},
					{
						name: "Live preview for reStructuredText",
						desc:
							"Edit .rst files like notes in live preview: titles, emphasis, links and directives are " +
							"drawn, and the line you are on shows its source.",
						control: { type: "toggle", key: "rstLivePreview" },
					},
					{ name: "Line numbers", control: { type: "toggle", key: "lineNumbers" } },
					{ name: "Wrap long lines", control: { type: "toggle", key: "lineWrap" } },
				],
			},
			{
				type: "list",
				heading: "Extensions",
				emptyState: "No extensions. Files without a view will follow the setting above.",
				items: settings.mappings.map((mapping, index) => ({
					id: `mapping-${index}`,
					name: mapping.ext === "" ? "(no extension)" : `.${mapping.ext}`,
					render: (setting: Setting) => this.renderMapping(setting, mapping),
				})),
				onDelete: (index: number) => {
					const mappings = settings.mappings.filter((_m, i) => i !== index);
					void this.saveMappings(mappings);
				},
				addItem: {
					name: "Add extension",
					action: () =>
						void this.saveMappings([
							...settings.mappings,
							{ ext: "new", view: VIEW_TYPE_ANY_FILE },
						]),
				},
				extraButtons: [
					(button) =>
						button
							.setIcon("rotate-ccw")
							.setTooltip("Reset to defaults")
							.onClick(() => void this.saveMappings(defaultSettings().mappings)),
				],
			},
		];
	}

	override getControlValue(key: string): unknown {
		return this.plugin.settings[key as keyof AnyFileSettings];
	}

	override async setControlValue(key: string, value: unknown): Promise<void> {
		await this.plugin.updateSettings({ [key]: value });
	}

	private renderMapping(setting: Setting, mapping: ExtensionMapping): void {
		const status = describeStatus(this.plugin.registry.statusOf(mapping));
		setting.setDesc(status.text);
		if (status.cls) setting.descEl.addClass(status.cls);

		setting.addText((text) => {
			text.setPlaceholder("No extension").setValue(mapping.ext);
			// Apply when the field is left, not on every keystroke.
			text.inputEl.addEventListener("change", () => {
				mapping.ext = normalizeExtension(text.getValue());
				void this.saveMappings(this.plugin.settings.mappings);
			});
		});
		setting.addDropdown((dropdown) => {
			for (const view of new Set([...this.plugin.registry.availableViewTypes(), mapping.view])) {
				dropdown.addOption(view, view === VIEW_TYPE_ANY_FILE ? "Any File editor" : view);
			}
			dropdown.setValue(mapping.view).onChange((view) => {
				mapping.view = view;
				void this.saveMappings(this.plugin.settings.mappings);
			});
		});
	}

	private async saveMappings(mappings: ExtensionMapping[]): Promise<void> {
		await this.plugin.updateSettings({ mappings: [...mappings] });
		this.update();
	}
}
