/** Keeps the place in the text of a talk while its page is drawn anew. */
import { isNodeOf } from "./dom.js";

/** The control in use, with its cursor and the scroll position; the function returned gives them back to the new page. Null when none is in use. */
export function fieldInUse(root: HTMLElement): (() => void) | null {
  const active = root.doc?.activeElement;
  if (!active || !root.contains(active)) return null;
  const key = active.getAttribute("data-key");
  if (key === null) return null;
  const cursor = isNodeOf(active, "HTMLTextAreaElement") ? [active.selectionStart, active.selectionEnd] as const : null;
  const top = root.scrollTop;
  return () => {
    const field = root.querySelector<HTMLElement>(`[data-key="${key}"]`);
    field?.focus({ preventScroll: true });
    if (cursor && isNodeOf(field, "HTMLTextAreaElement")) field.setSelectionRange(...cursor);
    root.scrollTop = top;
  };
}
