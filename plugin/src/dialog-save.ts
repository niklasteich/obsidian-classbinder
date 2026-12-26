/** Saving from a dialog: the button is locked meanwhile, and what was typed stays when nothing was saved. */
import type { ButtonComponent } from "obsidian";
import { messages } from "../../src/core/index.js";

/** "stale": another device changed a file, or what was to be changed is gone; the view has read everything again. */
export type WriteOutcome = "saved" | "failed" | "stale";

/** Ends the action of a dialog whose change was not saved. The reason has been said in a notice; this is the line in the dialog. */
export class NotSavedError extends Error {
  constructor(readonly canRetry: boolean) {
    super(canRetry ? messages.plugin.notSaved : messages.plugin.notSavedChanged);
  }
}

export function mustBeSaved(outcome: WriteOutcome): void {
  if (outcome !== "saved") throw new NotSavedError(outcome === "failed");
}

/** For an action without a dialog to keep open: the notice has said it all. */
export async function withoutDialog(action: Promise<void>): Promise<void> {
  try {
    await action;
  } catch (error) {
    if (!(error instanceof NotSavedError)) throw error;
  }
}

/** Runs what a dialog saves, one at a time, with its buttons locked. */
export class SaveLock {
  private isLocked = false;
  private readonly buttons: ButtonComponent[] = [];

  add(button: ButtonComponent): void {
    this.buttons.push(button);
  }

  /** The answer of the action, or why nothing was saved; undefined when pressed again meanwhile. */
  async run<T>(action: () => Promise<T>): Promise<T | string | undefined> {
    if (this.isLocked) return undefined;
    const focused = this.buttons.find((b) => b.buttonEl === activeDocument.activeElement);
    this.setLocked(true);
    // The dialog was made from data that is outdated now: saving it again would write over the newer state.
    let isOutdated = false;
    try {
      return await action();
    } catch (error) {
      if (!(error instanceof NotSavedError)) throw error;
      isOutdated = !error.canRetry;
      return error.message;
    } finally {
      if (!isOutdated) {
        this.setLocked(false);
        // A locked button loses the focus.
        focused?.buttonEl.focus();
      }
    }
  }

  private setLocked(isLocked: boolean): void {
    this.isLocked = isLocked;
    for (const b of this.buttons) b.setDisabled(isLocked);
  }
}
