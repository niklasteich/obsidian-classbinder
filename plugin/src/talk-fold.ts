/** A button that folds a part of a page in and out; it says its state, and Enter and Space work as on every button. */
import { setIcon } from "obsidian";

/** `onToggle` shows or hides the part; the page is not drawn anew, so the keyboard stays on the button. */
export function foldButton(parent: HTMLElement, fold: { cls: string; key: string; isOpen: boolean; onToggle: (isOpen: boolean) => void }): HTMLButtonElement {
  const button = parent.createEl("button", { cls: `classbinder-talk-unfold ${fold.cls}`, attr: { type: "button", "data-key": fold.key } });
  setIcon(button.createSpan({ cls: "classbinder-button-icon", attr: { "aria-hidden": "true" } }), "chevron-right");
  let { isOpen } = fold;
  const draw = () => {
    button.setAttr("aria-expanded", String(isOpen));
    fold.onToggle(isOpen);
  };
  button.addEventListener("click", () => {
    isOpen = !isOpen;
    draw();
  });
  draw();
  return button;
}
