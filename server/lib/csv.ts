// Spreadsheet apps execute cells starting with these characters as formulas.
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

/** Escapes a cell for CSV and neutralises spreadsheet formula injection. */
export function csvCell(value: string | null | undefined): string {
  let val = value ?? "";
  if (FORMULA_PREFIX.test(val)) val = `'${val}`;
  return `"${val.replace(/"/g, '""')}"`;
}

export function generateCsv(headers: string[], rows: string[][]): string {
  const BOM = "\uFEFF";
  const lines = [
    headers.map(csvCell).join(","),
    ...rows.map((row) => row.map(csvCell).join(",")),
  ];
  return BOM + lines.join("\r\n");
}
