/** The places of the vault the path fields offer, found by walking the folder tree from its root (no listing of every file). */

/** A file or folder as the tree gives it; a folder has children. */
export interface VaultNode {
  path: string;
  children?: readonly VaultNode[];
  extension?: string;
}

const byName = (a: string, b: string) => a.localeCompare(b, "de");
const isHidden = (path: string) => path.split("/").some((part) => part.startsWith("."));

/** Every node below the root that is not in a hidden folder. */
function* below(node: VaultNode): Generator<VaultNode> {
  for (const child of node.children ?? []) {
    if (isHidden(child.path)) continue;
    yield child;
    yield* below(child);
  }
}

/** The folders of the vault, not the root and not the hidden ones. */
export const vaultFolderPaths = (root: VaultNode): string[] =>
  [...below(root)]
    .filter((n) => n.children !== undefined)
    .map((n) => n.path)
    .sort(byName);

/** The files of the vault with one of the extensions. */
export const vaultFilePaths = (root: VaultNode, extensions: readonly string[]): string[] =>
  [...below(root)]
    .filter((n) => n.children === undefined && extensions.includes((n.extension ?? "").toLowerCase()))
    .map((n) => n.path)
    .sort(byName);
