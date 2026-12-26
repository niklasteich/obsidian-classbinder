import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("plugin/styles.css", "utf8");
const rule = (selector: string): string => css.split(`\n${selector} {`)[1]?.split("}")[0] ?? "";

describe("the page and the form of a list", () => {
  it("puts class, due date and the overdue sign on one line", () => {
    const line = rule(".classbinder-list-page .classbinder-admin-head .classbinder-muted");
    expect(line).toContain("display: flex");
    expect(line).toContain("align-items: center");
  });

  it("keeps the head off the table, as far as a group on the other pages", () => {
    expect(rule(".classbinder-list-page .classbinder-admin-head")).toContain("margin-bottom: var(--size-4-5)");
    expect(rule(".classbinder-group")).toContain("margin-top: var(--size-4-5)");
  });

  it("sets the people of the form in even columns", () => {
    expect(rule(".classbinder-checklist.is-people")).toContain("grid-template-columns: repeat(auto-fill");
    expect(readFileSync("plugin/src/list-form.ts", "utf8")).toContain("classbinder-checklist is-people");
  });
});
