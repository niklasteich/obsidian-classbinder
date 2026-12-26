/** Reading a CSV file: encoding, separator, quotes. Shared by the class list from Untis and the results of an assessment. */

const SEPARATORS = ["\t", ";", ","] as const;

/** UTF-8 if the bytes are valid UTF-8, otherwise Windows-1252 (older exports); a byte order mark is dropped. */
export function decodeCsv(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\uFEFF/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** The separator the header line uses: tab, semicolon or comma. */
export const separatorOf = (header: string): string => SEPARATORS.find((s) => header.includes(s)) ?? "\t";

/** Splits one line; quotes may hold the separator ("Ben, Karl"), two quotes are one. */
export function splitCsvLine(line: string, separator: string): string[] {
  const out: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i]!;
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === separator) {
      out.push(cell.trim());
      cell = "";
    } else cell += char;
  }
  out.push(cell.trim());
  return out;
}

export interface CsvTable {
  header: string[];
  /** The cells of every line that is not empty. */
  rows: string[][];
  /** The line number in the file of each row (the header is line 1). */
  lines: number[];
}

export function parseCsvTable(content: string): CsvTable {
  const lines = content.replace(/^\uFEFF/, "").split(/\r?\n/);
  const separator = separatorOf(lines[0] ?? "");
  const table: CsvTable = { header: splitCsvLine(lines[0] ?? "", separator), rows: [], lines: [] };
  lines.slice(1).forEach((raw, i) => {
    if (raw.trim() === "") return;
    table.rows.push(splitCsvLine(raw, separator));
    table.lines.push(i + 2);
  });
  return table;
}
