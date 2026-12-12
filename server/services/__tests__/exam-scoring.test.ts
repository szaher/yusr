import { describe, it, expect } from "vitest";
import {
  computeResult,
  servedQuestions,
  validateGrades,
  GradeValidationError,
} from "../exam-scoring";

// Regression tests for F-06 (pool denominator) and F-08 (score bounds).
const q = (id: string, points = 1) => ({ id, points });

describe("servedQuestions", () => {
  const template = [q("a"), q("b"), q("c"), q("d")];

  it("uses the stored draw order for pooled attempts", () => {
    expect(servedQuestions(template, ["c", "a"]).map((x) => x.id)).toEqual(["c", "a"]);
  });

  it("falls back to the whole template without a draw", () => {
    expect(servedQuestions(template, null)).toHaveLength(4);
  });

  it("ignores ids that are not in the template", () => {
    expect(servedQuestions(template, ["a", "zzz", 7])).toEqual([q("a")]);
  });
});

describe("computeResult", () => {
  it("2-of-4 pool answered fully correctly scores 100% and passes (F-06)", () => {
    const served = [q("a"), q("c")];
    const r = computeResult(served, [
      { questionId: "a", score: 1 },
      { questionId: "c", score: 1 },
    ], 60);
    expect(r).toEqual({ earned: 2, possible: 2, percentage: 100, passed: true });
  });

  it("counts only served questions", () => {
    const r = computeResult([q("a")], [
      { questionId: "a", score: 0 },
      { questionId: "b", score: 1 },
    ], 60);
    expect(r.percentage).toBe(0);
    expect(r.passed).toBe(false);
  });

  it("treats ungraded answers as zero and passes exactly at the threshold", () => {
    const r = computeResult([q("a", 3), q("b", 2)], [
      { questionId: "a", score: 3 },
      { questionId: "b", score: null },
    ], 60);
    expect(r.percentage).toBe(60);
    expect(r.passed).toBe(true);
  });

  it("returns 0% for an attempt with no points", () => {
    expect(computeResult([], [], 60).percentage).toBe(0);
  });
});

describe("validateGrades (F-08)", () => {
  const served = [q("a", 1), q("b", 5)];

  it("accepts scores within 0..points", () => {
    expect(() =>
      validateGrades(served, [
        { questionId: "a", score: 0 },
        { questionId: "b", score: 5 },
      ])
    ).not.toThrow();
  });

  it("rejects a score above the question's points", () => {
    expect(() => validateGrades(served, [{ questionId: "a", score: 5 }])).toThrow(
      GradeValidationError
    );
  });

  it("rejects negative, NaN and non-numeric scores", () => {
    for (const score of [-1, Number.NaN, "3", null]) {
      expect(() => validateGrades(served, [{ questionId: "b", score }])).toThrow(
        GradeValidationError
      );
    }
  });

  it("rejects grades for questions not served in the attempt", () => {
    expect(() => validateGrades(served, [{ questionId: "x", score: 0 }])).toThrow(
      GradeValidationError
    );
  });
});
