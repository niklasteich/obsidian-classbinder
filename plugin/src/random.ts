/** Chance for the groups. The random numbers come from the caller, so a test can pass its own. */
export type Random = () => number;

/** A whole number below `n`. */
export const pick = (n: number, random: Random): number => Math.min(n - 1, Math.floor(random() * n));

export function shuffled<T>(items: readonly T[], random: Random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = pick(i + 1, random);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
