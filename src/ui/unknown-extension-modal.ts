import { type App, Modal, Setting, type TFile } from "obsidian";

export type UnknownExtensionChoice = "add" | "system";

/** Asks what to do with a file whose extension nothing in Obsidian can open. */
export class UnknownExtensionModal extends Modal {
	constructor(
		app: App,
		private readonly file: TFile,
		private readonly onChoose: (choice: UnknownExtensionChoice) => Promise<void>,
	) {
		super(app);
	}

	override onOpen(): void {
		const ext = this.file.extension;
		this.setTitle(ext ? `Open .${ext} file` : "Open file without extension");
		this.contentEl.createEl("p", { text: `No view can open "${this.file.name}" yet.` });

		new Setting(this.contentEl)
			.addButton((button) =>
				button.setButtonText("Open in default app").onClick(() => this.choose("system")),
			)
			.addButton((button) =>
				button
					.setButtonText(ext ? `Add .${ext} and open here` : "Add and open here")
					.setCta()
					.onClick(() => this.choose("add")),
			);

		this.contentEl.createEl("p", {
			cls: "setting-item-description",
			text: "Adding puts the extension in the extension list, so it opens here from now on.",
		});
	}

	override onClose(): void {
		this.contentEl.empty();
	}

	private choose(choice: UnknownExtensionChoice): void {
		this.close();
		void this.onChoose(choice);
	}
}
