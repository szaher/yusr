/**
 * Pure exam scoring rules (no I/O), shared by grading and its tests.
 *
 * Grading policy implemented here (pending academic approval, see
 * docs/remediation/BLOCKERS.md):
 * - Only questions served to the student in this attempt count. With a pool,
 *   that is the drawn subset, not the whole template.
 * - Percentage = earned points / points of the served questions.
 * - A grader's score must be a finite number between 0 and the question's points.
 */
export type ServedQuestion = { id: string; points: number };
export type ScoredAnswer = { questionId: string; score: number | null };

export class GradeValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GradeValidationError";
  }
}

/** Questions served in an attempt: the stored draw order, else the template. */
export function servedQuestions<T extends { id: string }>(
  templateQuestions: T[],
  questionOrder: unknown
): T[] {
  if (!Array.isArray(questionOrder)) return templateQuestions;
  const byId = new Map(templateQuestions.map((q) => [q.id, q]));
  return questionOrder
    .map((id) => (typeof id === "string" ? byId.get(id) : undefined))
    .filter((q): q is T => q !== undefined);
}

export function validateGrades(
  served: ServedQuestion[],
  grades: { questionId: string; score: unknown }[]
): void {
  const byId = new Map(served.map((q) => [q.id, q]));
  for (const grade of grades) {
    const question = byId.get(grade.questionId);
    if (!question) {
      throw new GradeValidationError(
        `Question ${grade.questionId} was not part of this attempt`
      );
    }
    const score = grade.score;
    if (typeof score !== "number" || !Number.isFinite(score)) {
      throw new GradeValidationError(`Score for ${grade.questionId} is not a number`);
    }
    if (score < 0 || score > question.points) {
      throw new GradeValidationError(
        `Score for ${grade.questionId} must be between 0 and ${question.points}`
      );
    }
  }
}

export function computeResult(
  served: ServedQuestion[],
  answers: ScoredAnswer[],
  passingScore: number
): { earned: number; possible: number; percentage: number; passed: boolean } {
  const servedIds = new Set(served.map((q) => q.id));
  const possible = served.reduce((sum, q) => sum + q.points, 0);
  const earned = answers
    .filter((a) => servedIds.has(a.questionId))
    .reduce((sum, a) => sum + (a.score ?? 0), 0);
  const percentage = possible > 0 ? (earned / possible) * 100 : 0;
  return {
    earned,
    possible,
    percentage: Math.round(percentage * 100) / 100,
    passed: percentage >= passingScore,
  };
}
