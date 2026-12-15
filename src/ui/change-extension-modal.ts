import { type App, Modal, Notice, Setting, type TFile, normalizePath } from "obsidian";
import { normalizeExtension } from "../extension-registry";

/** Changes only a file's extension: add, change or remove it. */
export class ChangeExtensionModal extends Modal {
	private value: string;

	constructor(
		app: App,
		private readonly file: TFile,
	) {
		super(app);
		this.value = file.extension;
	}

	override onOpen(): void {
		this.setTitle("Change extension");
		this.contentEl.createEl("p", {
			cls: "setting-item-description",
			text: `${this.file.name} — leave empty to remove the extension.`,
		});

		new Setting(this.contentEl).setName("New extension").addText((text) => {
			text.setValue(this.value).onChange((value) => {
				this.value = value;
			});
			text.inputEl.addEventListener("keydown", (event) => {
				if (event.key !== "Enter") return;
				event.preventDefault();
				void this.submit();
			});
			window.setTimeout(() => text.inputEl.select(), 0);
		});

		new Setting(this.contentEl).addButton((button) =>
			button
				.setButtonText("Rename")
				.setCta()
				.onClick(() => void this.submit()),
		);
	}

	override onClose(): void {
		this.contentEl.empty();
	}

	private async submit(): Promise<void> {
		const ext = normalizeExtension(this.value);
		const { file } = this;
		const base = file.extension ? file.name.slice(0, -(file.extension.length + 1)) : file.name;
		const name = ext ? `${base}.${ext}` : base;
		const folder = file.parent && !file.parent.isRoot() ? file.parent.path : "";
		const newPath = normalizePath(folder ? `${folder}/${name}` : name);

		if (newPath === file.path) {
			this.close();
			return;
		}
		if (this.app.vault.getAbstractFileByPath(newPath)) {
			new Notice(`"${newPath}" already exists.`);
			return;
		}
		await this.app.fileManager.renameFile(file, newPath);
		this.close();
	}
}
