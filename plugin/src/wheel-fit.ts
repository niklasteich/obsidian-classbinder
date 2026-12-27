/** The finished groups for the class: letters as large as the window allows, so that they are read from the last row. */
const LARGEST = 72;
/** Smaller is not readable from afar; then the page scrolls. */
const SMALLEST = 22;
const STEP = 2;

/** Tries the sizes from large to small, each with every number of columns. `page` is the visible area, `stage` holds the groups. */
export function fitNames(page: HTMLElement, stage: HTMLElement): void {
  const names = Array.from(stage.querySelectorAll<HTMLElement>("li"));
  const groups = stage.querySelectorAll("section").length;
  const isWideEnough = () => names.every((li) => li.scrollWidth <= li.clientWidth);
  const apply = (size: number, columns: number) => stage.setCssProps({ "--classbinder-name-size": `${size}px`, "--classbinder-columns": String(columns) });
  stage.addClass("is-fitting");
  const isFound = (() => {
    for (let size = LARGEST; size >= SMALLEST; size -= STEP) {
      for (let columns = groups; columns > 0; columns--) {
        apply(size, columns);
        if (page.scrollHeight <= page.clientHeight && isWideEnough()) return true;
      }
    }
    return false;
  })();
  if (!isFound) {
    let columns = groups;
    do apply(SMALLEST, columns);
    while (--columns > 0 && !isWideEnough());
  }
  stage.removeClass("is-fitting");
}
