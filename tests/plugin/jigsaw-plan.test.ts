import { describe, expect, it } from "vitest";
import * as p from "../../plugin/src/jigsaw-plan.js";

const upTo = (n: number) => Array.from({ length: n + 1 }, (_, i) => i);

describe("the sizes of a jigsaw", () => {
  it.each([
    [22, 5, [5, 5, 4, 4, 4], [6, 6, 5, 5]],
    [18, 5, [4, 4, 4, 3, 3], [6, 6, 6]],
    [30, 5, [6, 6, 6, 6, 6], [5, 5, 5, 5, 5, 5]],
    [16, 5, [4, 3, 3, 3, 3], [6, 5, 5]],
  ])("%i people, %i topics", (here, topics, experts, homes) => {
    expect(p.jigsawPlan(here, topics)).toEqual({ experts, homes });
  });
  it("never leaves a home group with fewer people than topics", () => {
    for (const here of upTo(45)) for (const topics of p.topicChoices(here)) expect(Math.min(...p.jigsawPlan(here, topics).homes)).toBeGreaterThanOrEqual(topics);
  });
});

describe("how many topics are possible", () => {
  it.each([[0, []], [3, []], [4, [2]], [9, [2, 3, 4]], [10, [2, 3, 4, 5]]])("%i people: %j", (here, choices) => {
    expect(p.topicChoices(here)).toEqual(choices);
  });
  it("stops at the last letter", () => {
    expect(p.topicLimit(80)).toBe(26);
  });
  it.each([[22, 5], [18, 4], [30, 5], [16, 4], [9, 3], [4, 2], [3, null]])("suggests for %i people: %s", (here, topics) => {
    expect(p.suggestedTopics(here)).toBe(topics);
  });
  it("suggests a handy number wherever there is one", () => {
    for (const here of upTo(45)) if (p.topicChoices(here).some((n) => p.isHandy(here, n))) expect(p.isHandy(here, p.suggestedTopics(here)!)).toBe(true);
  });
});

describe("a word about unhandy sizes", () => {
  it.each([
    [22, 5, null],
    [22, 3, { side: "experts", isLarge: true, size: 8, topics: 4 }],
    [22, 8, { side: "experts", isLarge: false, size: 2, topics: 7 }],
    [22, 7, { side: "homes", isLarge: true, size: 8, topics: 5 }],
    [12, 2, { side: "homes", isLarge: false, size: 2, topics: 3 }],
    [4, 2, { side: "experts", isLarge: false, size: 2, topics: null }],
  ])("%i people, %i topics", (here, topics, advice) => {
    expect(p.sizeAdvice(here, topics)).toEqual(advice);
  });
  it("is true for every number it names", () => {
    for (const here of upTo(45)) for (const topics of p.topicChoices(here)) {
      const advice = p.sizeAdvice(here, topics);
      if (!advice?.topics) continue;
      const isMore = advice.topics > topics;
      for (const n of p.topicChoices(here).filter((one) => (isMore ? one >= advice.topics! : one <= advice.topics!))) {
        const sizes = p.jigsawPlan(here, n)[advice.side];
        expect(advice.isLarge ? Math.max(...sizes) : -Math.min(...sizes)).toBeLessThanOrEqual(advice.isLarge ? 6 : -3);
      }
    }
  });
});
