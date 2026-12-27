/** Which kind of groups the page of a jigsaw shows: remembered per set on this device, as it says nothing about the groups. */
import { z } from "zod";
import type { DeviceStorage } from "./absences.js";

export const SHOWN_KEY = "classbinder-jigsaw-shown";
const shownSides = z.enum(["experts", "homes", "both"]);
export type ShownSides = z.infer<typeof shownSides>;
const schema = z.record(z.string(), shownSides);

const all = (device: DeviceStorage): Record<string, ShownSides> => {
  const stored = schema.safeParse(device.loadLocalStorage(SHOWN_KEY));
  return stored.success ? stored.data : {};
};

export const loadShownSides = (device: DeviceStorage, setId: string): ShownSides | undefined => all(device)[setId];

/** Forgets sets that are gone. */
export function saveShownSides(device: DeviceStorage, setId: string, shown: ShownSides, sets: readonly string[]): void {
  const kept = Object.entries(all(device)).filter(([id]) => sets.includes(id));
  device.saveLocalStorage(SHOWN_KEY, { ...Object.fromEntries(kept), [setId]: shown });
}
