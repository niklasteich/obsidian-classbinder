/** Snippets in a remark: a tap puts one in, another tap takes it out while it still stands there unchanged. Pure. */
import { REMARK_MAX } from "../../src/core/index.js";

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The snippet as a part of its own: between commas or the ends of the remark. */
const asPart = (snippet: string) => new RegExp(`(^|,)\\s*${escaped(snippet)}\\s*(?=,|$)`);

export const hasSnippet = (remark: string, snippet: string): boolean => asPart(snippet).test(remark);

/** The remark after a tap on the snippet; null when it would become too long. */
export function toggleSnippet(remark: string, snippet: string): string | null {
  if (hasSnippet(remark, snippet)) return remark.replace(asPart(snippet), "").replace(/^\s*,\s*/, "").trim();
  const before = remark.trim().replace(/\s*,$/, "");
  const after = before === "" ? snippet : `${before}, ${snippet}`;
  return after.length > REMARK_MAX ? null : after;
}
