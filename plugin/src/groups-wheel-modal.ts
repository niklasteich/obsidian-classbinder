/**
 * The view for the class: the wheel turns out name by name who is in which group. It covers the whole window and shows
 * first names and groups only, never a rule, a job, a grade or what was arranged before.
 */
import { Modal, Notice, setIcon, setTooltip } from "obsidian";
import { messages } from "../../src/core/index.js";
import { coverJobs } from "./group-jobs.js";
import { openPeople, readyForPeople, takeSeat, type GroupSet } from "./groups.js";
import { currentGroup, drawNext, firstNames, nextPerson, shownWheel, startWheel, stopAngle, type Wheel } from "./group-wheel.js";
import { sidesOf, type GroupSide } from "./jigsaw.js";
import { sideLabel } from "./groups-cards.js";
import { absentNow, begunToday, changeSet, mixInput } from "./groups-save.js";
import { styleButton } from "./admin-rows.js";
import { selectField } from "./select-field.js";
import type { GradesView } from "./view.js";
import { mergeUndo } from "./view-write.js";
import { fitNames } from "./wheel-fit.js";
import { drawWheel } from "./wheel-drawing.js";
import { WheelSound } from "./wheel-sound.js";

const t = messages.plugin.groups;
const SECONDS = [2, 3, 4, 5, 6, 8, 10] as const;
const FULL_TURN = 360;
/** The name stands at the pointer for a moment before it moves to its group. */
const PAUSE_MS = 600;
/** Clicks closer together than this would only hum. */
const CLICK_GAP_MS = 45;

export function openWheel(view: GradesView, set: GroupSet): void {
  const today = begunToday(set);
  const wheel = startWheel(today, mixInput(view, today));
  if (!wheel) return void new Notice(t.wheel.nobody);
  new WheelModal(view, set, wheel).open();
}

/** The finished groups for the class, without the wheel. */
export const showGroups = (view: GradesView, set: GroupSet): void => new WheelModal(view, set, shownWheel(set, sidesOf(set)[0]!, absentNow(view))).open();

/** First names for the class; codes while the names are hidden or for whom none is known. */
function labelsOf(view: GradesView, ids: readonly string[]): (id: string) => string {
  if (!view.plugin.settings.showNames) return (id) => id;
  const people = ids.flatMap((id) => {
    const person = view.people.get(id);
    return person ? [{ id, firstName: person.firstName, lastName: person.lastName }] : [];
  });
  const names = firstNames(people);
  return (id) => names.get(id) ?? id;
}

class WheelModal extends Modal {
  /** The kind of groups on show: another one than the wheel fills only when all are full. */
  private side: GroupSide;
  private isTurning = false;
  private isClosed = false;
  private placedCount = 0;
  private readonly undoBefore: number;
  /** The button that opened this gets the keyboard back; saving in between draws the page behind anew. */
  private readonly openedBy: string | null;
  private readonly labelOf: (id: string) => string;
  private readonly sound = new WheelSound();
  private disc: Element | null = null;
  private live!: HTMLElement;
  private page!: HTMLElement;

  constructor(private readonly view: GradesView, private readonly set: GroupSet, private wheel: Wheel) {
    super(view.app);
    this.side = wheel.side;
    this.openedBy = view.groupsFocus;
    this.undoBefore = view.undoSteps.length;
    this.labelOf = labelsOf(view, wheel.groups.flatMap((g) => g.members));
  }

  onOpen(): void {
    // Always dark, as a projector shows it best; the class gives Obsidian's dark colours in the light theme too.
    this.modalEl.addClass("classbinder-wheel", "theme-dark");
    this.live = this.contentEl.createDiv({ cls: "classbinder-sr-only", attr: { role: "status", "aria-live": "polite" } });
    this.page = this.contentEl.createDiv({ cls: "classbinder-wheel-page" });
    this.draw();
    this.modalEl.win.addEventListener("resize", this.fit);
  }

  onClose(): void {
    this.isClosed = true;
    this.modalEl.win.removeEventListener("resize", this.fit);
    this.sound.close();
    this.contentEl.empty();
    const { view } = this;
    view.isGroupsHelpOpen = false;
    mergeUndo(view, this.undoBefore);
    view.groupsFocus = this.openedBy;
    if (this.placedCount > 0) view.status = { message: t.status.drawn(this.placedCount), canUndo: view.undoSteps.length > 0 };
    view.render();
    // The class may see the page now: it stands at the groups, not at the rules below them.
    view.contentEl.scrollTop = 0;
  }

  private readonly fit = (): void => {
    const stage = this.page.querySelector<HTMLElement>(".classbinder-wheel-stage.is-done");
    if (stage) fitNames(this.contentEl, stage);
  };

  private draw(): void {
    const { page, wheel } = this;
    page.empty();
    const now = currentGroup(wheel);
    const isDone = now < 0;
    this.drawBar(isDone);
    const stage = page.createDiv({ cls: `classbinder-wheel-stage${isDone ? " is-done" : ""}` });
    this.disc = isDone ? null : drawWheel(stage, wheel.left.map(this.labelOf));
    const groups = stage.createDiv({ cls: "classbinder-wheel-groups" });
    const shown = this.side === wheel.side ? wheel : shownWheel(wheel.plan, this.side, absentNow(this.view));
    shown.groups.forEach((g, i) => {
      const card = groups.createEl("section", { cls: `classbinder-wheel-group${i === now ? " is-current" : ""}` });
      card.createEl("h3", { text: sideLabel(this.set, this.side, g.index) });
      // The empty lines show how many places a group has.
      const list = card.createEl("ul");
      g.members.forEach((_, place) => list.createEl("li", { text: g.shown[place] === undefined ? "" : this.labelOf(g.shown[place]) }));
    });
    this.fit();
  }

  private drawBar(isDone: boolean): void {
    const bar = this.page.createDiv({ cls: "classbinder-wheel-bar" });
    const isJigsaw = this.set.kind === "jigsaw";
    bar.createEl("h2", { text: isJigsaw ? (isDone ? t.wheel.sidesDone : t.wheel.sidesForming)[this.side] : isDone ? t.wheel.done : t.wheel.forming });
    if (isDone && isJigsaw) this.drawSwitch(bar);
    if (!isDone) {
      const turn = bar.createEl("button", { attr: { type: "button" } });
      styleButton(turn, t.wheel.turn, "ferris-wheel", true);
      turn.addEventListener("click", () => this.turn(turn));
      turn.focus();
      this.drawSettings(bar);
    }
    const close = this.iconButton(bar, "x", t.wheel.close, () => this.close());
    if (isDone && !isJigsaw) close.focus();
  }

  /** Expert groups | home groups; the one on show has the focus, so the keyboard stays there. */
  private drawSwitch(bar: HTMLElement): void {
    const box = bar.createDiv({ cls: "classbinder-segmented", attr: { role: "group", "aria-label": t.wheel.switchLabel } });
    for (const side of sidesOf(this.set)) {
      const el = box.createEl("button", { cls: "classbinder-button", text: t.sides[side], attr: { type: "button", "aria-pressed": String(side === this.side) } });
      el.addEventListener("click", () => {
        this.side = side;
        this.draw();
      });
      if (side === this.side) el.focus();
    }
  }

  private drawSettings(bar: HTMLElement): void {
    const { settings } = this.view.plugin;
    const save = () => void this.view.plugin.saveData(settings);
    const duration = bar.createDiv({ cls: "classbinder-wheel-duration" });
    duration.createSpan({ text: t.wheel.duration, attr: { "aria-hidden": "true" } });
    selectField(duration, t.wheel.durationLabel, SECONDS.map((n) => [String(n), t.wheel.seconds(n)]), String(settings.wheelSeconds), (value) => {
      settings.wheelSeconds = Number(value);
      save();
    });
    const look = () => (settings.wheelSound ? { icon: "volume-2", label: t.wheel.soundOff } : { icon: "volume-x", label: t.wheel.soundOn });
    const sound = this.iconButton(bar, look().icon, look().label, () => {
      settings.wheelSound = !settings.wheelSound;
      save();
      // The click says at once that the sound is on, and tells whether this device plays it.
      if (settings.wheelSound) this.sound.unlock(this.modalEl.win, true);
      setIcon(sound, look().icon);
      setTooltip(sound, look().label);
      sound.setAttr("aria-label", look().label);
    });
  }

  private iconButton(bar: HTMLElement, icon: string, label: string, onClick: () => void): HTMLButtonElement {
    const el = bar.createEl("button", { cls: "classbinder-button classbinder-button-square", attr: { type: "button" } });
    setIcon(el, icon);
    setTooltip(el, label);
    el.setAttr("aria-label", label);
    el.addEventListener("click", onClick);
    return el;
  }

  /** One turn, one name. The set time counts also with "reduce motion": the turn is what the class came to see. */
  private turn(button: HTMLButtonElement): void {
    const id = nextPerson(this.wheel);
    if (this.isTurning || id === undefined || !this.disc) return;
    this.isTurning = true;
    button.disabled = true;
    const { wheelSeconds, wheelSound } = this.view.plugin.settings;
    if (wheelSound) this.sound.unlock(this.modalEl.win);
    const slices = this.wheel.left.length;
    const angle = stopAngle(this.wheel.left.indexOf(id), slices, wheelSeconds, Math.random);
    this.animate(this.disc, { angle, slice: FULL_TURN / slices, ms: wheelSeconds * 1000 }, () => this.modalEl.win.setTimeout(() => void this.arrive(), PAUSE_MS));
  }

  private animate(disc: Element, turn: { angle: number; slice: number; ms: number }, done: () => void): void {
    let start: number | null = null;
    let passed = 0;
    let clicked = 0;
    const step = (time: number) => {
      if (this.isClosed) return;
      start ??= time;
      const part = Math.min(1, (time - start) / turn.ms);
      // Fast at first, slower and slower towards the end.
      const angle = turn.angle * (1 - (1 - part) ** 3);
      disc.setAttribute("transform", `rotate(${angle})`);
      const edges = Math.floor(angle / turn.slice);
      if (edges > passed && time - clicked > CLICK_GAP_MS && this.view.plugin.settings.wheelSound) {
        this.sound.click();
        clicked = time;
      }
      passed = edges;
      if (part < 1) this.modalEl.win.requestAnimationFrame(step);
      else done();
    };
    this.modalEl.win.requestAnimationFrame(step);
  }

  /** The name goes to its group and is saved at once: closing the wheel in between loses nobody. */
  private async arrive(): Promise<void> {
    if (this.isClosed) return;
    const { wheel, appeared } = drawNext(this.wheel);
    const fresh = appeared.filter((p) => !this.set.groups.some((g) => g.members.includes(p.id)));
    if (fresh.length > 0) {
      const { people, absent } = mixInput(this.view, this.set);
      const here = people.filter((id) => !absent.has(id)).length;
      const place = (s: GroupSet) => {
        const next = fresh.reduce((now, p) => takeSeat(now, wheel.plan, p.id, absent), readyForPeople(begunToday(s), people.length, here));
        return openPeople(next, people).every((id) => absent.has(id)) ? coverJobs(next, absent, Math.random) : next;
      };
      // The notice has said why; the wheel must not go on showing what is not saved.
      if ((await changeSet(this.view, this.set.id, place, t.status.drawn(fresh.length))) !== "saved") return this.close();
      this.placedCount += fresh.length;
    }
    if (this.isClosed) return;
    this.wheel = wheel;
    this.isTurning = false;
    this.live.setText(appeared.map((p) => t.wheel.appeared(this.labelOf(p.id), sideLabel(this.set, wheel.side, p.index))).join(", "));
    this.draw();
  }
}
