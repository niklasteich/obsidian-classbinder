/** Who is absent today, per set of groups: kept on this device for the day only, never in the data store, so no record of absences builds up. */
import { z } from "zod";
import { studentId } from "../../src/core/index.js";

export const ABSENCES_KEY = "classbinder-absent-today";
const people = z.array(studentId);
/** `people` is the form from before every set had its own absences; it holds for the sets without an entry. */
const schema = z.object({ day: z.string(), sets: z.record(z.string(), people).default({}), people: people.default([]) });

/** The part of Obsidian's App that keeps something on the device. */
export interface DeviceStorage {
  loadLocalStorage(key: string): unknown;
  saveLocalStorage(key: string, data: unknown): void;
}

function storedToday(device: DeviceStorage, today: string): z.infer<typeof schema> {
  const stored = schema.safeParse(device.loadLocalStorage(ABSENCES_KEY));
  return stored.success && stored.data.day === today ? stored.data : { day: today, sets: {}, people: [] };
}

export function absentToday(device: DeviceStorage, today: string, setId: string): Set<string> {
  const stored = storedToday(device, today);
  return new Set(stored.sets[setId] ?? stored.people);
}

/** Takes a person out of every set, when the person is deleted. */
export function forgetAbsent(device: DeviceStorage, today: string, id: string): void {
  const stored = storedToday(device, today);
  const sets = Object.fromEntries(Object.entries(stored.sets).map(([setId, ids]) => [setId, ids.filter((x) => x !== id)]));
  const rest = stored.people.filter((x) => x !== id);
  const isEmpty = rest.length === 0 && Object.values(sets).every((ids) => ids.length === 0);
  device.saveLocalStorage(ABSENCES_KEY, isEmpty ? null : { ...stored, people: rest, sets });
}

/** Nothing stays on the device when nobody is absent from any set. */
export function saveAbsent(device: DeviceStorage, today: string, setId: string, absent: ReadonlySet<string>): void {
  const stored = storedToday(device, today);
  const sets = { ...stored.sets, [setId]: [...absent] };
  const isEmpty = stored.people.length === 0 && Object.values(sets).every((ids) => ids.length === 0);
  device.saveLocalStorage(ABSENCES_KEY, isEmpty ? null : { ...stored, sets });
}
