import { describe, expect, it } from "vitest";
import { vaultFilePaths, vaultFolderPaths, type VaultNode } from "../../plugin/src/path-vault.js";

const file = (path: string): VaultNode => ({ path, extension: path.split(".").pop()! });
const folder = (path: string, children: VaultNode[]): VaultNode => ({ path, children });
const root = folder("/", [
  folder("Klassen", [file("Klassen/Schluessel.csv"), folder("Klassen/Alt", [file("Klassen/Alt/Liste.CSV")]), file("Klassen/Notiz.md")]),
  folder(".obsidian", [folder(".obsidian/plugins", [])]),
  folder("Ausdrucke", [folder("Ausdrucke/.cache", [])]),
  file("Start.md"),
]);

describe("plugin: places of the vault for the path fields, found by walking the folders", () => {
  it("lists every folder but the root and the hidden ones, sorted", () => {
    expect(vaultFolderPaths(root)).toEqual(["Ausdrucke", "Klassen", "Klassen/Alt"]);
  });

  it("lists the files with one of the extensions, whatever the case, sorted", () => {
    expect(vaultFilePaths(root, ["csv"])).toEqual(["Klassen/Alt/Liste.CSV", "Klassen/Schluessel.csv"]);
    expect(vaultFilePaths(root, ["md"])).toEqual(["Klassen/Notiz.md", "Start.md"]);
    expect(vaultFilePaths(root, [])).toEqual([]);
  });

  it("offers nothing from a hidden folder, even a file", () => {
    const hidden = folder("/", [folder(".git", [file(".git/config.csv")])]);
    expect(vaultFilePaths(hidden, ["csv"])).toEqual([]);
  });
});
