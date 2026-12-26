/**
 * Small helpers that work on every supported Obsidian (1.8.7 and later) and in pop-out windows.
 * An element of a pop-out window is no `instanceof` of the main window's classes; `instanceOf` of Obsidian is deprecated since 1.16,
 * and `instanceof` across windows only works from there on. So the class is taken from the window the node itself belongs to.
 */
import type { ButtonComponent } from "obsidian";

type NodeClass = "Node" | "HTMLElement" | "HTMLInputElement" | "HTMLTextAreaElement";
type InstanceOf<K extends NodeClass> = K extends "Node" ? Node : K extends "HTMLElement" ? HTMLElement : K extends "HTMLInputElement" ? HTMLInputElement : HTMLTextAreaElement;

export function isNodeOf<K extends NodeClass>(value: unknown, kind: K): value is InstanceOf<K> {
  if (typeof value !== "object" || value === null) return false;
  const node = value as Node;
  if (![1, 3, 9].includes(node.nodeType)) return false;
  const win = ((node.ownerDocument ?? (node as unknown as Document)).defaultView ?? null) as unknown as Record<string, unknown> | null;
  const constructor = win?.[kind];
  // The same test as `node instanceof constructor`, written as a prototype check so it does not depend on `instanceof` working across windows (only from 1.16).
  return typeof constructor === "function" && Object.prototype.isPrototypeOf.call((constructor as { prototype: object }).prototype, node);
}

/** The red main button of a destructive step, the same in every dialog: solid red from 1.13 on (`setDestructive` with `setCta`; `setDestructive` alone is pale), else the class of the old warning style. */
export function markDestructive(button: ButtonComponent): ButtonComponent {
  // Named here instead of using Obsidian's typing: the method is newer than `minAppVersion`, so it may be missing.
  const styled: { setDestructive?: () => ButtonComponent } = button;
  if (styled.setDestructive) styled.setDestructive().setCta();
  else button.buttonEl.addClass("mod-warning");
  return button;
}
