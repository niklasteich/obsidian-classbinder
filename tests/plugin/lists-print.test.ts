import { describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { schoolTermOf } from "../../plugin/src/lists-print.js";
import { exportFolderFor } from "../../plugin/src/export-folder.js";

describe("plugin: the export folder of a list", () => {
  it("is in the school year of today, which starts in August", () => {
    expect(schoolTermOf("2027-01-15")).toBe("2026/27-1");
    expect(schoolTermOf("2026-08-01")).toBe("2026/27-1");
    expect(schoolTermOf("2026-07-31")).toBe("2025/26-1");
    expect(schoolTermOf("2099-12-31")).toBe("2099/00-1");
    expect(exportFolderFor("Export", schoolTermOf("2027-01-15"), "AX23")).toBe("Export/2026-27/AX23");
  });
});
