/**
 * How many topics and groups a jigsaw has for the people who are here. Pure arithmetic.
 * Every topic needs one expert per home group, so the smallest expert group sets the number of home groups;
 * whoever is left over joins a full one: a topic twice is better than one that is missing.
 */
export const TOPICS_MIN = 2;
const HOMES_MIN = 2;
/** The fewest people a jigsaw is possible with. */
export const JIGSAW_MIN = TOPICS_MIN * HOMES_MIN;
/** Expert groups are named by letters. */
export const TOPICS_MAX = 26;
/** Group sizes people work well in. */
const GOOD = { from: 3, to: 6 };

/** `count` divided as evenly as possible, the larger parts first. */
const divided = (count: number, parts: number): number[] => Array.from({ length: parts }, (_, i) => Math.floor(count / parts) + (i < count % parts ? 1 : 0));

export const homeCount = (here: number, topics: number): number => Math.max(1, Math.floor(here / topics));

export interface JigsawPlan {
  /** The sizes of the expert groups, one per topic. */
  experts: number[];
  /** The sizes of the home groups. */
  homes: number[];
}

export const jigsawPlan = (here: number, topics: number): JigsawPlan => ({ experts: divided(here, topics), homes: divided(here, homeCount(here, topics)) });

/** The most topics that still give two home groups; below `TOPICS_MIN` no jigsaw is possible. */
export const topicLimit = (here: number): number => Math.min(TOPICS_MAX, Math.floor(here / HOMES_MIN));

export const topicChoices = (here: number): number[] => Array.from({ length: Math.max(0, topicLimit(here) - TOPICS_MIN + 1) }, (_, i) => TOPICS_MIN + i);

const fits = (sizes: readonly number[]): boolean => sizes.every((n) => n >= GOOD.from && n <= GOOD.to);
export const isHandy = (here: number, topics: number): boolean => Object.values(jigsawPlan(here, topics)).every(fits);

/** The number of topics to start with: a handy one where there is one, with expert and home groups of about the same size. Null when no jigsaw is possible. */
export function suggestedTopics(here: number): number | null {
  const all = topicChoices(here);
  const handy = all.filter((topics) => isHandy(here, topics));
  const distance = (topics: number) => Math.abs(here / topics - topics);
  return (handy.length > 0 ? handy : all).reduce<number | null>((best, topics) => (best === null || distance(topics) < distance(best) ? topics : best), null);
}

export interface SizeAdvice {
  side: keyof JigsawPlan;
  isLarge: boolean;
  /** The size that is too large or too small. */
  size: number;
  /** From this number of topics on (or up to it) the groups have a good size; null when no number helps. */
  topics: number | null;
}

/** What is unhandy about the sizes; null when nothing is. The expert groups come first. */
export function sizeAdvice(here: number, topics: number): SizeAdvice | null {
  const plan = jigsawPlan(here, topics);
  const side = (["experts", "homes"] as const).find((one) => !fits(plan[one]));
  if (side === undefined) return null;
  const isLarge = Math.max(...plan[side]) > GOOD.to;
  const isGood = (n: number) => (isLarge ? Math.max(...jigsawPlan(here, n)[side]) <= GOOD.to : Math.min(...jigsawPlan(here, n)[side]) >= GOOD.from);
  // More topics make expert groups smaller and home groups larger.
  const needsMore = (side === "experts") === isLarge;
  const others = topicChoices(here).filter((n) => (needsMore ? n > topics : n < topics));
  const good = needsMore ? others.find((_, i) => others.slice(i).every(isGood)) : others.filter((_, i) => others.slice(0, i + 1).every(isGood)).pop();
  return { side, isLarge, size: isLarge ? Math.max(...plan[side]) : Math.min(...plan[side]), topics: good ?? null };
}
