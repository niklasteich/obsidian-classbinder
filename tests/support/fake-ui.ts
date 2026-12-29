/**
 * A small stand-in for the parts of Obsidian's interface that the forms use: elements that remember what was
 * created in them, settings with their controls, and modals. It lets a test see which rows and controls a form builds.
 */
type Options = string | { text?: string; cls?: string | string[]; type?: string; attr?: Record<string, string>; value?: string };

export class FakeEl {
  readonly children: FakeEl[] = [];
  readonly classes = new Set<string>();
  readonly attrs: Record<string, string> = {};
  readonly listeners = new Map<string, ((event: unknown) => void)[]>();
  textContent = "";
  value = "";
  checked = false;
  disabled = false;
  type = "";
  rows = 0;
  inputMode = "";
  parent: FakeEl | null = null;
  constructor(readonly tag: string, parent?: FakeEl) {
    parent?.children.push(this);
    this.parent = parent ?? null;
  }
  /** Moves `node` to just behind this element, as the DOM does. */
  after(node: FakeEl) {
    this.place(node, 1);
  }
  before(node: FakeEl) {
    this.place(node, 0);
  }
  private place(node: FakeEl, offset: number) {
    const list = this.parent!.children;
    if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1);
    node.parent = this.parent;
    list.splice(list.indexOf(this) + offset, 0, node);
  }
  createEl(tag: string, options: Options = {}): FakeEl {
    const el = new FakeEl(tag, this);
    const o = typeof options === "string" ? { text: options } : options;
    if (o.text) el.textContent = o.text;
    if (o.cls) for (const c of [o.cls].flat().flatMap((names) => names.split(/\s+/))) el.classes.add(c);
    if (o.type) el.type = o.type;
    if (o.value) el.value = o.value;
    Object.assign(el.attrs, o.attr ?? {});
    return el;
  }
  createDiv(options: Options = {}) {
    return this.createEl("div", options);
  }
  createSpan(options: Options = {}) {
    return this.createEl("span", options);
  }
  appendChild(child: FakeEl) {
    child.parent = this;
    this.children.push(child);
    return child;
  }
  addClass(...names: string[]) {
    for (const c of names) this.classes.add(c);
  }
  removeClass(c: string) {
    this.classes.delete(c);
  }
  toggleClass(c: string, on: boolean) {
    if (on) this.classes.add(c);
    else this.classes.delete(c);
  }
  /** The nearest element from here upwards with the class (".name" selectors only). */
  closest(selector: string): FakeEl | null {
    for (let el: FakeEl | null = this; el; el = el.parent) if (el.classes.has(selector.slice(1))) return el;
    return null;
  }
  /** Simple selectors only: tag, .class, [name="value"], :not([name]), and combinations of them on one element. */
  querySelectorAll(selector: string): FakeEl[] {
    const not = [...selector.matchAll(/:not\(\[([\w-]+)\]\)/g)].map((m) => m[1]!);
    const rest = selector.replace(/:not\([^)]*\)/g, "");
    const tag = /^[a-z]+/.exec(rest)?.[0];
    const classes = [...rest.matchAll(/\.([\w-]+)/g)].map((m) => m[1]!);
    const attrs = [...rest.matchAll(/\[([\w-]+)="([^"]*)"\]/g)];
    return this.all().filter(
      (e) => (!tag || e.tag === tag) && classes.every((c) => e.classes.has(c)) && attrs.every(([, k, v]) => e.attrs[k!] === v) && not.every((n) => (n === "disabled" ? !e.disabled : !(n in e.attrs))),
    );
  }
  querySelector(selector: string): FakeEl | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  hasClass(c: string) {
    return this.classes.has(c);
  }
  setAttr(name: string, value: string) {
    this.attrs[name] = value;
  }
  setAttribute(name: string, value: string) {
    this.attrs[name] = value;
  }
  get ownerDocument() {
    return { createElementNS: (_space: string, tag: string) => new FakeEl(tag) };
  }
  setCssProps() {}
  /** A window whose animation runs at once: every picture comes a second after the one before. */
  get win() {
    return { navigator: {}, addEventListener: () => undefined, removeEventListener: () => undefined, setTimeout: (fn: () => void) => (fn(), 0), requestAnimationFrame: (fn: (time: number) => void) => (setImmediate(() => fn((frames.time += 1000))), 0) };
  }
  getAttribute(name: string): string | null {
    return this.attrs[name] ?? null;
  }
  toggleAttribute(name: string, force: boolean) {
    if (force) this.attrs[name] = "";
    else delete this.attrs[name];
  }
  removeAttribute(name: string) {
    delete this.attrs[name];
  }
  setText(text: string) {
    this.textContent = text;
  }
  getText() {
    return this.textContent;
  }
  prepend(child: FakeEl) {
    child.parent = this;
    this.children.unshift(child);
  }
  empty() {
    this.children.length = 0;
    this.textContent = "";
  }
  addEventListener(name: string, fn: (event: unknown) => void) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), fn]);
  }
  focus() {
    focused.el = this;
  }
  scrollIntoView(_options?: unknown) {
    scrolled.els.push(this);
  }
  /** Fires the listeners of an event, e.g. "change" or "click". */
  fire(name: string, event: object = {}) {
    for (const fn of this.listeners.get(name) ?? []) fn({ ...event });
  }
  click() {
    this.fire("click", { stopPropagation: () => undefined });
  }
  /** Every element below this one, in document order. */
  all(): FakeEl[] {
    return this.children.flatMap((c) => [c, ...c.all()]);
  }
}

const frames = { time: 0 };
export const focused: { el: FakeEl | null } = { el: null };
export const scrolled: { els: FakeEl[] } = { els: [] };

class Component {
  constructor(readonly el: FakeEl) {}
}

export class FakeSetting {
  readonly settingEl: FakeEl;
  readonly infoEl: FakeEl;
  readonly controlEl: FakeEl;
  readonly descEl: FakeEl;
  name = "";
  description = "";
  constructor(parent: FakeEl) {
    this.settingEl = parent.createDiv({ cls: "setting-item" });
    this.infoEl = this.settingEl.createDiv({ cls: "setting-item-info" });
    this.descEl = this.infoEl.createDiv({ cls: "setting-item-description" });
    this.controlEl = this.settingEl.createDiv({ cls: "setting-item-control" });
    settingsOf.set(this.settingEl, this);
  }
  setName(name: string) {
    this.name = name;
    return this;
  }
  setDesc(description: string) {
    this.description = description;
    return this;
  }
  setClass(c: string) {
    this.settingEl.addClass(c);
    return this;
  }
  addText(build: (t: unknown) => void) {
    const input = this.controlEl.createEl("input", { type: "text" });
    const t = {
      inputEl: input,
      setValue(v: string) {
        input.value = v;
        return t;
      },
      setPlaceholder(v: string) {
        input.attrs.placeholder = v;
        return t;
      },
      onChange(fn: (v: string) => void) {
        input.addEventListener("input", () => fn(input.value));
        return t;
      },
    };
    build(t);
    return this;
  }
  addTextArea(build: (t: unknown) => void) {
    const area = this.controlEl.createEl("textarea");
    const t = {
      inputEl: area,
      setValue(v: string) {
        area.value = v;
        return t;
      },
      setPlaceholder(v: string) {
        area.attrs.placeholder = v;
        return t;
      },
      onChange(fn: (v: string) => void) {
        area.addEventListener("input", () => fn(area.value));
        return t;
      },
    };
    build(t);
    return this;
  }
  addDropdown(build: (d: unknown) => void) {
    const select = this.controlEl.createEl("select");
    const options: [string, string][] = [];
    select.empty = () => void (options.length = 0);
    const d = {
      selectEl: select,
      options,
      addOption(value: string, label: string) {
        options.push([value, label]);
        return d;
      },
      addOptions(all: Record<string, string>) {
        options.push(...Object.entries(all));
        return d;
      },
      setValue(v: string) {
        select.value = v;
        return d;
      },
      setDisabled(v: boolean) {
        select.disabled = v;
        return d;
      },
      onChange(fn: (v: string) => void) {
        select.addEventListener("change", () => fn(select.value));
        return d;
      },
    };
    build(d);
    selectOptions.set(select, options);
    return this;
  }
  addButton(build: (b: unknown) => void) {
    const button = this.controlEl.createEl("button");
    // Like Obsidian's ButtonComponent: the click is ignored while the component is disabled, whatever the element says.
    let isDisabled = false;
    let onClick: ((event: unknown) => void) | null = null;
    button.addEventListener("click", (event) => {
      if (!isDisabled && onClick) onClick(event);
    });
    const b = {
      buttonEl: button,
      setButtonText(v: string) {
        button.textContent = v;
        return b;
      },
      setCta() {
        return b;
      },
      setWarning() {
        return b;
      },
      setIcon() {
        return b;
      },
      setTooltip() {
        return b;
      },
      setDisabled(v: boolean) {
        isDisabled = v;
        button.disabled = v;
        return b;
      },
      onClick(fn: (event: unknown) => void) {
        onClick = fn;
        return b;
      },
    };
    build(b);
    return this;
  }
  addToggle(build: (t: unknown) => void) {
    const box = this.controlEl.createEl("input", { type: "checkbox" });
    const t = {
      setValue(v: boolean) {
        box.checked = v;
        return t;
      },
      setTooltip() {
        return t;
      },
      onChange(fn: (v: boolean) => void) {
        box.addEventListener("change", () => fn(box.checked));
        return t;
      },
    };
    build(t);
    return this;
  }
  /** Obsidian's ExtraButtonComponent is a div with an icon, not a button element. */
  addExtraButton(build?: (b: unknown) => void) {
    const el = this.controlEl.createDiv({ cls: "clickable-icon extra-setting-button" });
    const b = {
      extraSettingsEl: el,
      setIcon() {
        return b;
      },
      setTooltip(tooltip: string) {
        el.attrs["aria-label"] = tooltip;
        return b;
      },
      setDisabled(v: boolean) {
        el.disabled = v;
        return b;
      },
      onClick(fn: () => void) {
        el.addEventListener("click", () => {
          if (!el.disabled) fn();
        });
        return b;
      },
    };
    build?.(b);
    return this;
  }
  /** Disables every control of the row, as Obsidian does. */
  setDisabled(v: boolean) {
    for (const el of this.controlEl.all()) el.disabled = v;
    return this;
  }
}

export const settingsOf = new WeakMap<FakeEl, FakeSetting>();
const selectOptions = new WeakMap<FakeEl, [string, string][]>();

export const optionsOf = (select: FakeEl): [string, string][] => selectOptions.get(select) ?? [];

export class FakeModal {
  static opened: FakeModal[] = [];
  readonly modalEl = new FakeEl("div");
  readonly contentEl = this.modalEl.createDiv();
  titleText = "";
  isOpen = false;
  readonly scope = { register: () => undefined };
  constructor(readonly app: unknown) {}
  setTitle(title: string) {
    this.titleText = title;
  }
  open() {
    this.isOpen = true;
    FakeModal.opened.push(this);
    (this as unknown as { onOpen(): void }).onOpen();
  }
  close() {
    this.isOpen = false;
    (this as unknown as { onClose?(): void }).onClose?.();
  }
}

export interface Row {
  label: string;
  /** What the row holds: "text", "select", "checkbox", "textarea", "button". */
  controls: string[];
  description: string;
  setting: FakeSetting;
}

const kindOf = (el: FakeEl) => (el.tag === "input" ? el.type || "text" : el.tag);

/** The rows of any container (a group box of a page), in order. */
export function rowsIn(container: FakeEl): Row[] {
  return container
    .all()
    .map((c) => settingsOf.get(c))
    .filter((s): s is FakeSetting => s !== undefined)
    .map((s) => ({ label: s.name, controls: [], description: s.description, setting: s }));
}

/** The rows of a form, in order: its label and the controls it really contains. */
export function rowsOf(modal: FakeModal): Row[] {
  return modal.contentEl.children
    .map((c) => settingsOf.get(c))
    .filter((s): s is FakeSetting => s !== undefined)
    .map((s) => ({ label: s.name, controls: s.controlEl.all().filter((e) => ["input", "select", "textarea", "button"].includes(e.tag)).map(kindOf), description: s.description || s.descEl.all().map((e) => e.textContent).join(""), setting: s }));
}

/** Installs the globals that Obsidian provides to plugins. */
export function installGlobals(): void {
  const g = globalThis as Record<string, unknown>;
  g.createDiv = (options: Options = {}) => new FakeEl("div").createDiv(options);
  g.createEl = (tag: string, options: Options = {}) => new FakeEl("div").createEl(tag, options);
  g.activeDocument = { querySelector: () => null };
  g.window = { setTimeout: (fn: () => void) => (fn(), 0), clearTimeout: () => undefined };
}

/** The module vi.mock("obsidian") returns for the forms. */
export function fakeObsidianModule(base: Record<string, unknown>) {
  class Notice {
    static shown: string[] = [];
    constructor(message: string) {
      Notice.shown.push(message);
    }
  }
  class ItemView {
    readonly contentEl = new FakeEl("div");
    readonly app: unknown;
    constructor(readonly leaf: { app: unknown }) {
      this.app = leaf.app;
    }
  }
  class SuggestModal extends FakeModal {}
  class Scope {}
  /** Keeps the entries of the menu opened last, so a test can choose one by its title. */
  class Menu {
    static items: { title: string; run: () => void }[] = [];
    constructor() {
      Menu.items = [];
    }
    addItem(build: (item: unknown) => void): this {
      const entry = { title: "", run: () => undefined as void };
      const item = { setTitle: (title: string) => ((entry.title = title), item), setIcon: () => item, onClick: (run: () => void) => ((entry.run = run), item) };
      build(item);
      Menu.items.push(entry);
      return this;
    }
    showAtMouseEvent(): void {}
  }
  class AbstractInputSuggest {}
  return { ...base, ItemView, SuggestModal, Platform: { isDesktopApp: true, isMobile: false, isMacOS: true }, Modal: FakeModal, Setting: FakeSetting, Notice, Scope, Menu, AbstractInputSuggest, setIcon: () => undefined, setTooltip: () => undefined, Component };
}
