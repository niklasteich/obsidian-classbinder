/** Lists of short texts kept in the administration: jobs of the groups, snippets for remarks, topics of talks. Pure functions; every text stands in its list once, whatever its case. */
export const TEXT_MAX = 60;

export const cleanText = (text: string): string => text.replace(/\s+/g, " ").trim().slice(0, TEXT_MAX).trim();
/** A text of the list, whatever its case. */
export const knownText = (list: readonly string[], text: string): string | undefined => list.find((t) => t.toLowerCase() === text.toLowerCase());

/** Null when the text is there already or empty. */
export function addText(list: readonly string[], text: string): string[] | null {
  const clean = cleanText(text);
  return clean === "" || knownText(list, clean) !== undefined ? null : [...list, clean];
}

/** The text keeps its place; `name` is how it reads now. Null when another one reads like that or it is empty. */
export function renameText(list: readonly string[], text: string, name: string): { list: string[]; name: string } | null {
  const clean = cleanText(name);
  if (clean === "" || knownText(list.filter((t) => t !== text), clean) !== undefined) return null;
  return { list: list.map((t) => (t === text ? clean : t)), name: clean };
}

export const removeText = (list: readonly string[], text: string): string[] => list.filter((t) => t !== text);

/** Takes the text out and puts it at the place `to`; a place outside of the list changes nothing. */
export function moveText(list: readonly string[], from: number, to: number): string[] {
  const moved = [...list];
  if (moved[from] === undefined || moved[to] === undefined) return moved;
  moved.splice(to, 0, ...moved.splice(from, 1));
  return moved;
}
