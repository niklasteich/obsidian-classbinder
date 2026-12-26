/** Drawing the page again when the day has changed (due dates move), without costing the user a half-typed remark, the focus or the scroll position. */
export interface DayRedraw {
  /** The day the page was last drawn for. */
  shownDay: string;
  contentEl: { scrollTop: number };
  /** Key of the tick box that has the focus on a list page. */
  listFocus: string | null;
  render(): void;
}

/**
 * Returns whether the page was drawn again. While a text field has the focus nothing is drawn (the next call tries again);
 * otherwise the scroll position comes back and a focused tick box gets its focus back.
 */
export function redrawForNewDay(view: DayRedraw, now: string, active: { typing: boolean; focusKey: string | null }): boolean {
  if (now === view.shownDay || active.typing) return false;
  const top = view.contentEl.scrollTop;
  if (active.focusKey !== null) view.listFocus = active.focusKey;
  view.render();
  view.contentEl.scrollTop = top;
  return true;
}
