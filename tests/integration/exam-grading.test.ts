import { describe, it, expect, afterAll } from "vitest";
import { db } from "@/server/db/client";
import {
  getOrCreateSubmission,
  saveAnswers,
  gradeSubmission,
  createRetakeSubmission,
} from "@/server/services/exam";
import { createUser, createGroupWithStudents, createExam, mcQuestion } from "./fixtures";

// Regression tests for the assessment findings, reproducing audit probes
// T1-T5 (evidence/audit-exam-verify.log) against the real services.
afterAll(async () => {
  await db.$disconnect();
});

async function scenario(opts: Omit<Parameters<typeof createExam>[0], "groupId" | "createdById">) {
  const admin = await createUser("admin");
  const { group, students } = await createGroupWithStudents(1);
  const { template, instance } = await createExam({ ...opts, groupId: group.id, createdById: admin.id });
  const student = students[0];
  return { admin, template, instance, studentProfileId: student.profile.id, studentUserId: student.user.id };
}

const answer = (questionId: string, value: string | null) => ({ questionId, answer: value });

describe("F-02 recitation grading", () => {
  it("grades an attempt with an unanswered RECITATION question", async () => {
    const s = await scenario({ questions: [mcQuestion(), { type: "RECITATION", points: 1 }] });
    await getOrCreateSubmission(s.instance.id, s.studentProfileId);
    const [mc, recitation] = s.template.questions;
    const sub = await saveAnswers(s.instance.id, s.studentProfileId, JSON.stringify([answer(mc.id, "0")]), true, s.studentUserId);

    await gradeSubmission(
      { submissionId: sub.id, grades: JSON.stringify([
        { questionId: mc.id, score: 1 },
        { questionId: recitation.id, score: 1, recitationResult: "EXCELLENT" },
      ]) },
      s.admin.id
    );

    const after = await db.examSubmission.findUniqueOrThrow({ where: { id: sub.id }, include: { answers: true } });
    expect(after.status).toBe("GRADED");
    expect(after.totalScore).toBe(100);
    expect(after.answers.find((a) => a.questionId === recitation.id)?.score).toBe(1);
  });
});

describe("F-05 attempt limit", () => {
  it("rejects a second submission when maxAttempts=1 and keeps one row", async () => {
    const s = await scenario({ questions: [mcQuestion()], maxAttempts: 1 });
    await getOrCreateSubmission(s.instance.id, s.studentProfileId);
    const q = s.template.questions[0].id;
    await saveAnswers(s.instance.id, s.studentProfileId, JSON.stringify([answer(q, "1")]), true, s.studentUserId);

    await expect(
      saveAnswers(s.instance.id, s.studentProfileId, JSON.stringify([answer(q, "0")]), true, s.studentUserId)
    ).rejects.toThrow("Exam already submitted");

    const rows = await db.examSubmission.count({ where: { instanceId: s.instance.id, studentId: s.studentProfileId } });
    expect(rows).toBe(1);
  });

  it("allows a retake only through createRetakeSubmission and within maxAttempts", async () => {
    const s = await scenario({ questions: [mcQuestion()], maxAttempts: 2 });
    await getOrCreateSubmission(s.instance.id, s.studentProfileId);
    const q = s.template.questions[0].id;
    const first = await saveAnswers(s.instance.id, s.studentProfileId, JSON.stringify([answer(q, "1")]), true, s.studentUserId);
    await gradeSubmission({ submissionId: first.id, grades: JSON.stringify([{ questionId: q, score: 0 }]) }, s.admin.id);

    const retake = await createRetakeSubmission(s.instance.id, s.studentProfileId);
    expect(retake.attemptNumber).toBe(2);
    const second = await saveAnswers(s.instance.id, s.studentProfileId, JSON.stringify([answer(q, "0")]), true, s.studentUserId);
    expect(second.id).toBe(retake.id);
    await gradeSubmission({ submissionId: second.id, grades: JSON.stringify([{ questionId: q, score: 1 }]) }, s.admin.id);

    await expect(createRetakeSubmission(s.instance.id, s.studentProfileId)).rejects.toThrow("Maximum attempts reached");
  });
});

describe("F-06 pool scoring", () => {
  it("2-of-4 pool answered fully correctly scores 100% and passes", async () => {
    const s = await scenario({ questions: [mcQuestion(), mcQuestion(), mcQuestion(), mcQuestion()], poolPick: 2 });
    const view = await getOrCreateSubmission(s.instance.id, s.studentProfileId);
    const drawn = view.questionOrder as string[];
    expect(drawn).toHaveLength(2);
    const sub = await saveAnswers(s.instance.id, s.studentProfileId, JSON.stringify(drawn.map((id) => answer(id, "0"))), true, s.studentUserId);
    await gradeSubmission({ submissionId: sub.id, grades: JSON.stringify(drawn.map((id) => ({ questionId: id, score: 1 }))) }, s.admin.id);

    const after = await db.examSubmission.findUniqueOrThrow({ where: { id: sub.id } });
    expect(after.totalScore).toBe(100);
    expect(after.passed).toBe(true);
  });

  it("ignores answers to pool questions that were not drawn", async () => {
    const s = await scenario({ questions: [mcQuestion(), mcQuestion(), mcQuestion(), mcQuestion()], poolPick: 2 });
    const view = await getOrCreateSubmission(s.instance.id, s.studentProfileId);
    const drawn = new Set(view.questionOrder as string[]);
    const notDrawn = s.template.questions.find((q) => !drawn.has(q.id))!;
    const sub = await saveAnswers(s.instance.id, s.studentProfileId, JSON.stringify([answer(notDrawn.id, "0")]), true, s.studentUserId);
    const saved = await db.examAnswer.count({ where: { submissionId: sub.id, questionId: notDrawn.id } });
    expect(saved).toBe(0);
  });
});

describe("F-08 score bounds", () => {
  it("rejects a score above the question's points and leaves the attempt SUBMITTED", async () => {
    const s = await scenario({ questions: [mcQuestion()] });
    await getOrCreateSubmission(s.instance.id, s.studentProfileId);
    const q = s.template.questions[0].id;
    const sub = await saveAnswers(s.instance.id, s.studentProfileId, JSON.stringify([answer(q, "1")]), true, s.studentUserId);

    await expect(
      gradeSubmission({ submissionId: sub.id, grades: JSON.stringify([{ questionId: q, score: 5 }]) }, s.admin.id)
    ).rejects.toThrow(/between 0 and 1/);
    const after = await db.examSubmission.findUniqueOrThrow({ where: { id: sub.id } });
    expect(after.status).toBe("SUBMITTED");
    expect(after.totalScore).toBeNull();
  });
});

describe("F-07 timer", () => {
  it("starts the timer when the questions are first shown", async () => {
    const s = await scenario({ questions: [mcQuestion()], timeLimitMinutes: 10 });
    const view = await getOrCreateSubmission(s.instance.id, s.studentProfileId);
    expect(view.status).toBe("IN_PROGRESS");
    expect(view.startedAt).toBeInstanceOf(Date);
  });

  it("rejects a save after the time limit and finalises the attempt for grading", async () => {
    const s = await scenario({ questions: [mcQuestion()], timeLimitMinutes: 10 });
    const view = await getOrCreateSubmission(s.instance.id, s.studentProfileId);
    const q = s.template.questions[0].id;
    await saveAnswers(s.instance.id, s.studentProfileId, JSON.stringify([answer(q, "0")]), false, s.studentUserId);
    // Simulate an attempt started 11 minutes ago.
    await db.examSubmission.update({ where: { id: view.id }, data: { startedAt: new Date(Date.now() - 11 * 60_000) } });

    await expect(
      saveAnswers(s.instance.id, s.studentProfileId, JSON.stringify([answer(q, "1")]), true, s.studentUserId)
    ).rejects.toThrow("Time limit exceeded");

    const after = await db.examSubmission.findUniqueOrThrow({ where: { id: view.id }, include: { answers: true } });
    expect(after.status).toBe("SUBMITTED");
    expect(after.answers[0].answer).toBe("0");
  });

  it("finalises an abandoned expired attempt when it is next accessed", async () => {
    const s = await scenario({ questions: [mcQuestion()], timeLimitMinutes: 10 });
    const view = await getOrCreateSubmission(s.instance.id, s.studentProfileId);
    await db.examSubmission.update({ where: { id: view.id }, data: { startedAt: new Date(Date.now() - 60 * 60_000) } });

    const again = await getOrCreateSubmission(s.instance.id, s.studentProfileId);
    expect(again.id).toBe(view.id);
    expect(again.status).toBe("SUBMITTED");
  });
});
