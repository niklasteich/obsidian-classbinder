import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("plugin/styles.css", "utf8");
/** The value of a property in the rule with exactly this selector. */
const value = (selector: string, property: string): string | undefined =>
  css.split("}").find((rule) => rule.replace(/\/\*[\s\S]*?\*\//g, "").split("{")[0]!.trim() === selector)
    ?.split("{")[1]?.match(new RegExp(`(?:^|[\\s;])${property}: ([^;]+);`))?.[1];

/** Colours of Obsidian's own theme. */
const THEMES = {
  light: { "base-00": "#ffffff", "base-60": "#707070", "base-100": "#222222", yellow: "#e0ac00", cyan: "#00bfbc", pink: "#d53984", green: "#08b94e", purple: "#7852ee", orange: "#ec7500" },
  dark: { "base-00": "#1c1c1c", "base-60": "#999999", "base-100": "#dadada", yellow: "#e0de71", cyan: "#53dfdd", pink: "#fa99cd", green: "#44cf6e", purple: "#a882ff", orange: "#e9973f" },
} as const;
type Theme = keyof typeof THEMES;

const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
const luminance = (color: number[]) => {
  const [r, g, b] = color.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: number[], b: number[]) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
};
/** A property as the theme shows it: its own rule wins over the common one. */
const inTheme = (theme: Theme, selector: string, property: string) => value(`.theme-${theme} ${selector}`, property) ?? value(selector, property);
const color = (theme: Theme, text: string | undefined) => rgb(THEMES[theme][text!.match(/--color-([\w-]+)/)![1] as keyof (typeof THEMES)["light"]]);

describe.each(["light", "dark"] as const)("the wheel in the %s theme", (theme) => {
  const page = rgb(THEMES[theme]["base-00"]);

  it("has names that can be read on every slice", () => {
    const label = color(theme, inTheme(theme, ".classbinder-wheel-label", "fill"));
    const opacity = Number(inTheme(theme, ".classbinder-wheel-slice", "fill-opacity") ?? 1);
    for (let k = 0; k < 6; k++) {
      const slice = color(theme, value(`.classbinder-wheel-slice.is-color-${k}`, "fill")).map((c, i) => c * opacity + page[i]! * (1 - opacity));
      expect(contrast(label, slice), `slice ${k}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("has a pointer and frames around the groups that stand out from the page", () => {
    expect(contrast(color(theme, value(".classbinder-wheel-pointer", "fill")), page)).toBeGreaterThanOrEqual(3);
    expect(contrast(color(theme, value(".classbinder-wheel-group", "border")), page)).toBeGreaterThanOrEqual(3);
  });
});
