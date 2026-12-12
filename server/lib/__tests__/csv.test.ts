import { describe, it, expect } from "vitest";
import { csvCell, generateCsv } from "../csv";

// Regression tests for F-11 (CSV formula injection).
describe("csvCell", () => {
  it("neutralises cells that spreadsheets would evaluate", () => {
    expect(csvCell('=HYPERLINK("http://x","y")')).toBe(`"'=HYPERLINK(""http://x"",""y"")"`);
    for (const v of ["+1", "-1+2", "@SUM(A1)", "\tcmd", "\rcmd"]) {
      expect(csvCell(v).startsWith(`"'`)).toBe(true);
    }
  });

  it("leaves ordinary values unchanged and escapes quotes", () => {
    expect(csvCell("Ahmad")).toBe('"Ahmad"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("")).toBe('""');
    expect(csvCell(null)).toBe('""');
  });
});

describe("generateCsv", () => {
  it("writes a UTF-8 BOM and CRLF rows", () => {
    expect(generateCsv(["a"], [["=1"]])).toBe('﻿"a"\r\n"\'=1"');
  });
});
