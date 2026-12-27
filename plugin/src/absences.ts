/** Who is absent today: kept on this device for the day only, never in the data store, so no record of absences builds up. */
import { z } from "zod";
import { studentId } from "../../src/core/index.js";

export const ABSENCES_KEY = "classbinder-absent-today";
const schema = z.object({ day: z.string(), people: z.array(studentId) });

/** The part of Obsidian's App that keeps something on the device. */
export interface DeviceStorage {
  loadLocalStorage(key: string): unknown;
  saveLocalStorage(key: string, data: unknown): void;
}

export function absentToday(device: DeviceStorage, today: string): Set<string> {
  const stored = schema.safeParse(device.loadLocalStorage(ABSENCES_KEY));
  return new Set(stored.success && stored.data.day === today ? stored.data.people : []);
}

/** Null removes what is stored, so nothing stays when nobody is absent. */
export const saveAbsent = (device: DeviceStorage, today: string, people: ReadonlySet<string>): void => device.saveLocalStorage(ABSENCES_KEY, people.size === 0 ? null : { day: today, people: [...people] });
