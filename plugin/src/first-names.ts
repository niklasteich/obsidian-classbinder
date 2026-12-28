/** First names, for what the class sees and for printing. */
import type { GradesView } from "./view.js";

/** First names; where two are the same, as many letters of the last name as it takes to tell them apart. */
export function firstNames(people: readonly { id: string; firstName: string; lastName: string }[]): Map<string, string> {
  const labels = new Map<string, string>();
  for (const p of people) {
    const first = p.firstName || p.lastName;
    const same = people.filter((o) => o.id !== p.id && (o.firstName || o.lastName) === first);
    const alike = (n: number) => same.some((o) => o.lastName.slice(0, n).toLowerCase() === p.lastName.slice(0, n).toLowerCase());
    let letters = same.length === 0 || p.firstName === "" ? 0 : 1;
    while (letters > 0 && letters < p.lastName.length && alike(letters)) letters++;
    const rest = p.lastName.slice(0, letters);
    labels.set(p.id, letters === 0 ? first : `${first} ${rest}${letters < p.lastName.length ? "." : ""}`);
  }
  return labels;
}

/** How the people are called in class; codes while the names are hidden or for whom none is known. */
export function firstNamesOf(view: GradesView, ids: readonly string[]): (id: string) => string {
  if (!view.plugin.settings.showNames) return (id) => id;
  const people = ids.flatMap((id) => {
    const person = view.people.get(id);
    return person ? [{ id, firstName: person.firstName, lastName: person.lastName }] : [];
  });
  const names = firstNames(people);
  return (id) => names.get(id) ?? id;
}
