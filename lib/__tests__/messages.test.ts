import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import path from "path";

// Regression test for N-01: admin organization pages rendered raw keys
// because messages were missing; ar and en must define the same keys.
function load(locale: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path.join(process.cwd(), "messages", `${locale}.json`), "utf8"));
}

function keys(obj: unknown, prefix = ""): string[] {
  if (typeof obj !== "object" || obj === null) return [prefix];
  return Object.entries(obj).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

describe("translation messages", () => {
  const ar = load("ar");
  const en = load("en");

  it("defines the same keys in Arabic and English", () => {
    const arKeys = new Set(keys(ar));
    const enKeys = new Set(keys(en));
    expect([...arKeys].filter((k) => !enKeys.has(k))).toEqual([]);
    expect([...enKeys].filter((k) => !arKeys.has(k))).toEqual([]);
  });

  it("defines every key used by the admin organization pages", () => {
    const pages = ["levels", "classes", "groups"].map((p) =>
      readFileSync(
        path.join(process.cwd(), "app", "[locale]", "(dashboard)", "admin", p, "page.tsx"),
        "utf8"
      )
    );
    const used = new Set(pages.flatMap((src) => [...src.matchAll(/\bt\("([A-Za-z]+)"/g)].map((m) => m[1])));
    for (const locale of [ar, en]) {
      const org = (locale.admin as Record<string, Record<string, string>>).organization;
      expect([...used].filter((k) => !(k in org))).toEqual([]);
    }
  });
});
