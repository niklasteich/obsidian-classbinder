/** Dragging people between the groups with pointer events: with the mouse by the whole row, on a touch screen by the handle (the rest scrolls). */
export interface DragTarget {
  labelOf: (id: string) => string;
  /** `target`: the data-group it was dropped on. */
  onDrop: (id: string, target: string) => void;
}

/** Movement in pixels from which a press counts as dragging, not as a click. */
const THRESHOLD = 6;
/** Near the upper and lower edge the page scrolls along. */
const EDGE = 100;
const SCROLL_STEP = 9;

interface Drag {
  id: string;
  row: HTMLElement;
  pointer: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  /** The name at the pointer, once it is moving. */
  ghost: HTMLElement | null;
  over: HTMLElement | null;
}

class Dragging {
  private drag: Drag | null = null;
  /** The click that ends a drag must not press the button below it. */
  private skipClick = false;

  constructor(private readonly area: HTMLElement, private readonly scroller: HTMLElement, private readonly target: DragTarget) {
    area.addEventListener("pointerdown", (e) => this.press(e));
    area.addEventListener("pointermove", (e) => this.move(e));
    area.addEventListener("pointerup", () => this.end(true));
    area.addEventListener("pointercancel", () => this.end(false));
    // Drawing the page again takes the area away; the name at the pointer must go with it.
    // A finger is captured by the handle first; that the handle loses it to the area is no end.
    area.addEventListener("lostpointercapture", (e) => e.target === area && this.end(false));
    area.addEventListener("click", (e) => this.click(e), true);
  }

  private press(e: PointerEvent): void {
    this.skipClick = false;
    const from = e.target as Element;
    const row = from.closest<HTMLElement>("[data-person]");
    if (!row || e.button !== 0 || from.closest("select, input")) return;
    if (e.pointerType !== "mouse" && !from.closest(".classbinder-groups-grip")) return;
    this.drag = { id: row.getAttribute("data-person")!, row, pointer: e.pointerId, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, ghost: null, over: null };
  }

  private move(e: PointerEvent): void {
    const drag = this.drag;
    if (!drag || e.pointerId !== drag.pointer) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (!drag.ghost) {
      if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < THRESHOLD) return;
      this.area.setPointerCapture(drag.pointer);
      drag.ghost = this.area.doc.body.createDiv({ cls: "classbinder-groups-ghost", text: this.target.labelOf(drag.id) });
      drag.row.addClass("is-dragged");
      this.scrollAlong();
    }
    this.aim(drag);
  }

  private aim(drag: Drag): void {
    drag.ghost?.setCssProps({ "--classbinder-x": `${drag.x}px`, "--classbinder-y": `${drag.y}px` });
    // The line with "Rückgängig" may lie over a group: the group behind it counts.
    const over = this.area.doc.elementsFromPoint(drag.x, drag.y).map((el) => el.closest<HTMLElement>("[data-group]")).find((el) => el !== null) ?? null;
    if (over === drag.over) return;
    drag.over?.removeClass("is-target");
    over?.addClass("is-target");
    drag.over = over;
  }

  private scrollAlong(): void {
    const drag = this.drag;
    if (!drag?.ghost) return;
    if (!this.area.isConnected) return this.end(false);
    const box = this.scroller.getBoundingClientRect();
    const step = drag.y < box.top + EDGE ? -SCROLL_STEP : drag.y > box.bottom - EDGE ? SCROLL_STEP : 0;
    if (step !== 0) {
      this.scroller.scrollTop += step;
      this.aim(drag);
    }
    this.area.win.requestAnimationFrame(() => this.scrollAlong());
  }

  private end(isDrop: boolean): void {
    const drag = this.drag;
    this.drag = null;
    if (!drag?.ghost) return;
    drag.ghost.remove();
    drag.row.removeClass("is-dragged");
    drag.over?.removeClass("is-target");
    this.skipClick = true;
    if (!isDrop || !drag.over) return;
    this.target.onDrop(drag.id, drag.over.getAttribute("data-group")!);
  }

  private click(e: MouseEvent): void {
    // The keyboard "clicks" without a press before it (detail 0) and is never the end of a drag.
    if (!this.skipClick || e.detail === 0) return;
    this.skipClick = false;
    e.stopPropagation();
    e.preventDefault();
  }
}

/** Every element with data-person can be dragged onto one with data-group. */
export function enableDragging(area: HTMLElement, scroller: HTMLElement, target: DragTarget): void {
  new Dragging(area, scroller, target);
}
