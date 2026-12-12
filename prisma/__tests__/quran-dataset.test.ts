import { describe, it, expect } from "vitest";
import ayahs from "../data/quran-ayah-text.json";

// Mechanical integrity checks of the bundled dataset (F-18). They do not
// verify the text itself; that requires a qualified reviewer (see BLOCKERS.md).
type Ayah = { surahNumber: number; ayahNumber: number; textAr: string; textEn: string; page: number };
const data = ayahs as Ayah[];

describe("quran-ayah-text.json", () => {
  it("has 6236 unique ayahs across 114 surahs", () => {
    expect(data).toHaveLength(6236);
    expect(new Set(data.map((a) => `${a.surahNumber}:${a.ayahNumber}`)).size).toBe(6236);
    expect(new Set(data.map((a) => a.surahNumber)).size).toBe(114);
  });

  it("contains no byte-order marks or other zero-width no-break spaces", () => {
    const withBom = data.filter((a) => a.textAr.includes("﻿") || a.textEn.includes("﻿"));
    expect(withBom.map((a) => `${a.surahNumber}:${a.ayahNumber}`)).toEqual([]);
  });
});
