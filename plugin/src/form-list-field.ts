/** A list in a form: every entry can be typed over or removed, and Enter adds the next one. */
import { setIcon, setTooltip } from "obsidian";

export interface ListField {
  label: string;
  /** One entry per line. */
  value: string;
  placeholder: string;
  addLabel: string;
  removeLabel: (name: string) => string;
  /** One line per entry: a removed one leaves its line empty, so the others keep their places. The last line is what stands in the empty field. */
  onChange: (value: string) => void;
}

/** Returns the field for the next entry. */
export function addListField(parent: HTMLElement, field: ListField): HTMLInputElement {
  const lines = field.value.split("\n").filter(Boolean);
  const box = parent.createDiv({ cls: "classbinder-list-field", attr: { role: "group", "aria-label": field.label } });
  const rows = box.createDiv({ cls: "classbinder-list-field-rows" });
  const last = box.createDiv({ cls: "classbinder-list-field-row" });
  const next = last.createEl("input", { type: "text", attr: { "aria-label": field.addLabel, placeholder: field.placeholder } });
  const changed = () => field.onChange([...lines, next.value].join("\n"));
  const onEnter = (input: HTMLInputElement, run: () => void) =>
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      run();
    });

  const drawRow = (index: number) => {
    const row = rows.createDiv({ cls: "classbinder-list-field-row" });
    const input = row.createEl("input", { type: "text", value: lines[index]!, attr: { "aria-label": field.label } });
    input.addEventListener("input", () => {
      lines[index] = input.value;
      changed();
    });
    onEnter(input, () => next.focus());
    iconButton(row, "trash-2", field.removeLabel(lines[index]!), () => {
      lines[index] = "";
      row.remove();
      changed();
      next.focus();
    });
  };
  const add = () => {
    if (next.value.trim() !== "") drawRow(lines.push(next.value.trim()) - 1);
    next.value = "";
    changed();
    next.focus();
  };

  lines.forEach((_, index) => drawRow(index));
  next.addEventListener("input", changed);
  onEnter(next, add);
  iconButton(last, "plus", field.addLabel, add);
  return next;
}

function iconButton(row: HTMLElement, icon: string, label: string, onClick: () => void): void {
  const el = row.createEl("button", { cls: "clickable-icon", attr: { type: "button" } });
  setIcon(el, icon);
  setTooltip(el, label);
  el.setAttr("aria-label", label);
  el.addEventListener("click", onClick);
}
