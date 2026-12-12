import { db } from "@/server/db/client";
import { createAuditLog } from "./audit-log";
import { createNotification, createBulkNotifications } from "./notification";
import { computeResult, servedQuestions, validateGrades } from "./exam-scoring";
import type {
  CreateTemplateInput,
  UpdateTemplateInput,
  AddQuestionInput,
  AssignToGroupsInput,
  ChangeInstanceStatusInput,
  GradeSubmissionInput,
} from "@/lib/validations/exam";
import type { Prisma } from "@/prisma/generated/prisma/client";

function shuffleArray<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// ── Template CRUD ──

export async function createTemplate(input: CreateTemplateInput, actorId: string) {
  const template = await db.examTemplate.create({
    data: {
      title: input.title,
      description: input.description || null,
      passingScore: input.passingScore,
      totalPoints: 0,
      createdById: actorId,
    },
  });

  await createAuditLog({
    actorId,
    action: "exam_template.create",
    entityType: "ExamTemplate",
    entityId: template.id,
    metadata: { title: input.title },
  });

  return template;
}

export async function updateTemplate(input: UpdateTemplateInput, actorId: string) {
  const template = await db.examTemplate.update({
    where: { id: input.templateId },
    data: {
      title: input.title,
      description: input.description || null,
      passingScore: input.passingScore,
    },
  });

  await createAuditLog({
    actorId,
    action: "exam_template.update",
    entityType: "ExamTemplate",
    entityId: template.id,
    metadata: { title: input.title },
  });

  return template;
}

export async function getTemplate(templateId: string) {
  return db.examTemplate.findUnique({
    where: { id: templateId },
    include: {
      questions: {
        orderBy: { order: "asc" },
        include: {
          fromSurah: { select: { number: true, nameAr: true, nameEn: true } },
          toSurah: { select: { number: true, nameAr: true, nameEn: true } },
        },
      },
      _count: { select: { instances: true } },
    },
  });
}

export async function listTemplates() {
  return db.examTemplate.findMany({
    include: {
      _count: { select: { questions: true, instances: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

// ── Questions ──

export async function addQuestion(input: AddQuestionInput, actorId: string) {
  let parsedOptions: { label: string; isCorrect: boolean }[] | undefined;
  if (input.type === "TRUE_FALSE") {
    const correctIsTrue = input.correctAnswer === "true";
    parsedOptions = [
      { label: "True", isCorrect: correctIsTrue },
      { label: "False", isCorrect: !correctIsTrue },
    ];
  } else if (input.type === "MULTIPLE_CHOICE" && input.options) {
    try {
      parsedOptions = JSON.parse(input.options);
    } catch {
      throw new Error("Invalid JSON format for question options");
    }
  }

  const tags = input.tags
    ? input.tags.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean)
    : [];

  const MAX_RETRIES = 3;
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const question = await db.$transaction(async (tx) => {
        const maxOrder = await tx.examQuestion.findFirst({
          where: { templateId: input.templateId },
          orderBy: { order: "desc" },
          select: { order: true },
        });
        const nextOrder = (maxOrder?.order ?? 0) + 1 + attempt;

        const q = await tx.examQuestion.create({
          data: {
            templateId: input.templateId,
            type: input.type,
            text: input.text,
            points: input.points,
            order: nextOrder,
            options: parsedOptions || undefined,
            correctAnswer: (input.type === "SHORT_ANSWER" || input.type === "TRUE_FALSE") ? input.correctAnswer : undefined,
            fromSurahNumber: input.type === "RECITATION" ? input.fromSurahNumber : undefined,
            fromAyah: input.type === "RECITATION" ? input.fromAyah : undefined,
            toSurahNumber: input.type === "RECITATION" ? input.toSurahNumber : undefined,
            toAyah: input.type === "RECITATION" ? input.toAyah : undefined,
            tags,
          },
        });

        const result = await tx.examQuestion.aggregate({
          where: { templateId: input.templateId },
          _sum: { points: true },
        });
        await tx.examTemplate.update({
          where: { id: input.templateId },
          data: { totalPoints: result._sum.points ?? 0 },
        });

        return q;
      });

      await createAuditLog({
        actorId,
        action: "exam_question.add",
        entityType: "ExamTemplate",
        entityId: input.templateId,
        metadata: { questionId: question.id, type: input.type, tags },
      });

      return question;
    } catch (error: unknown) {
      const prismaError = error as { code?: string };
      if (prismaError.code === "P2002" && attempt < MAX_RETRIES - 1) {
        continue;
      }
      throw error;
    }
  }
  throw new Error("Failed to add question after maximum retries");
}

export async function deleteQuestion(questionId: string, templateId: string, actorId: string) {
  await db.$transaction(async (tx) => {
    await tx.examQuestion.delete({ where: { id: questionId } });

    const result = await tx.examQuestion.aggregate({
      where: { templateId },
      _sum: { points: true },
    });
    await tx.examTemplate.update({
      where: { id: templateId },
      data: { totalPoints: result._sum.points ?? 0 },
    });
  });

  await createAuditLog({
    actorId,
    action: "exam_question.delete",
    entityType: "ExamTemplate",
    entityId: templateId,
    metadata: { questionId },
  });
}

async function recalculateTotalPoints(templateId: string) {
  const result = await db.examQuestion.aggregate({
    where: { templateId },
    _sum: { points: true },
  });
  await db.examTemplate.update({
    where: { id: templateId },
    data: { totalPoints: result._sum.points ?? 0 },
  });
}

// ── Instances ──

export async function assignToGroups(input: AssignToGroupsInput, actorId: string) {
  let groupIds: string[];
  try {
    groupIds = JSON.parse(input.groupIds);
  } catch {
    throw new Error("Invalid JSON format for groupIds");
  }

  let poolConfig: { pick: number; tags?: string[] } | null = null;
  if (input.poolPick) {
    const poolTags = input.poolTags
      ? input.poolTags.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean)
      : undefined;

    const questions = await db.examQuestion.findMany({
      where: { templateId: input.templateId },
      select: { tags: true },
    });

    const matchingCount = poolTags
      ? questions.filter((q) => q.tags.some((t) => poolTags.includes(t))).length
      : questions.length;

    if (input.poolPick > matchingCount) {
      throw new Error(
        `Not enough questions matching the selected tags. Found ${matchingCount}, need ${input.poolPick}.`
      );
    }

    poolConfig = { pick: input.poolPick, ...(poolTags ? { tags: poolTags } : {}) };
  }

  const instances = await Promise.all(
    groupIds.map((groupId) =>
      db.examInstance.create({
        data: {
          templateId: input.templateId,
          groupId,
          sessionId: input.sessionId || null,
          startDate: new Date(input.startDate),
          endDate: new Date(input.endDate),
          status: "DRAFT",
          createdById: actorId,
          timeLimitMinutes: input.timeLimitMinutes || null,
          shuffleQuestions: input.shuffleQuestions === "true",
          maxAttempts: input.maxAttempts || null,
          poolConfig: poolConfig || undefined,
        },
      }),
    ),
  );

  await createAuditLog({
    actorId,
    action: "exam_instance.assign",
    entityType: "ExamTemplate",
    entityId: input.templateId,
    metadata: { groupIds, count: groupIds.length },
  });

  return instances;
}

const VALID_INSTANCE_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ["PUBLISHED"],
  PUBLISHED: ["IN_PROGRESS", "DRAFT"],
  IN_PROGRESS: ["COMPLETED", "DRAFT"],
  COMPLETED: ["DRAFT"],
};

export async function changeInstanceStatus(input: ChangeInstanceStatusInput, actorId: string) {
  const current = await db.examInstance.findUniqueOrThrow({
    where: { id: input.instanceId },
    include: {
      template: { select: { title: true } },
      group: {
        include: {
          students: { include: { student: { select: { userId: true } } } },
        },
      },
    },
  });

  if (input.status !== "DRAFT") {
    const allowed = VALID_INSTANCE_TRANSITIONS[current.status];
    if (!allowed || !allowed.includes(input.status)) {
      throw new Error(`Invalid transition from ${current.status} to ${input.status}`);
    }
  }

  const instance = await db.examInstance.update({
    where: { id: input.instanceId },
    data: { status: input.status },
  });

  if (input.status === "PUBLISHED") {
    const studentUserIds = current.group.students.map((gs) => gs.student.userId);
    if (studentUserIds.length > 0) {
      await createBulkNotifications(
        studentUserIds,
        "EXAM_PUBLISHED",
        `New exam available: ${current.template.title}`
      );
    }
  }

  await createAuditLog({
    actorId,
    action: `exam_instance.${input.status.toLowerCase()}`,
    entityType: "ExamInstance",
    entityId: input.instanceId,
    metadata: { status: input.status },
  });

  return instance;
}

export async function customizeInstance(instanceId: string, customizations: string, actorId: string) {
  let parsed: Prisma.InputJsonValue;
  try {
    parsed = JSON.parse(customizations) as Prisma.InputJsonValue;
  } catch {
    throw new Error("Invalid JSON format for customizations");
  }
  const instance = await db.examInstance.update({
    where: { id: instanceId },
    data: { customizations: parsed },
  });

  await createAuditLog({
    actorId,
    action: "exam_instance.customize",
    entityType: "ExamInstance",
    entityId: instanceId,
    metadata: {},
  });

  return instance;
}

export async function getModeratorInstances(userId: string, filter?: "active" | "all") {
  const profile = await db.moderatorProfile.findUnique({
    where: { userId },
    select: { groups: { select: { id: true } } },
  });
  if (!profile) return [];

  const groupIds = profile.groups.map((g) => g.id);

  return db.examInstance.findMany({
    where: {
      groupId: { in: groupIds },
      ...(filter === "active" || !filter
        ? { status: { in: ["PUBLISHED", "IN_PROGRESS"] } }
        : {}),
    },
    include: {
      template: { select: { title: true, totalPoints: true, passingScore: true } },
      group: { select: { name: true } },
      _count: { select: { submissions: true } },
    },
    orderBy: { updatedAt: "desc" },
  });
}

export async function getInstanceDetail(instanceId: string) {
  const timing = await db.examInstance.findUnique({
    where: { id: instanceId },
    select: { id: true, timeLimitMinutes: true, endDate: true },
  });
  if (timing) await finalizeExpiredAttempts(timing);

  return db.examInstance.findUnique({
    where: { id: instanceId },
    include: {
      template: {
        include: {
          questions: {
            orderBy: { order: "asc" },
            include: {
              fromSurah: { select: { number: true, nameAr: true, nameEn: true } },
              toSurah: { select: { number: true, nameAr: true, nameEn: true } },
            },
          },
        },
      },
      group: {
        include: {
          students: {
            include: {
              student: {
                include: { user: { select: { id: true, name: true, nameAr: true } } },
              },
            },
          },
          moderator: { select: { userId: true } },
        },
      },
      submissions: {
        include: {
          student: {
            include: { user: { select: { id: true, name: true, nameAr: true } } },
          },
        },
        orderBy: { attemptNumber: "asc" },
      },
    },
  });
}

export async function getAllInstances(filter?: "active" | "all") {
  return db.examInstance.findMany({
    where:
      filter === "active" || !filter
        ? { status: { not: "COMPLETED" } }
        : {},
    include: {
      template: { select: { title: true, totalPoints: true, passingScore: true } },
      group: { select: { name: true } },
      _count: { select: { submissions: true } },
      submissions: {
        select: { totalScore: true, passed: true, status: true, studentId: true },
      },
    },
    orderBy: { updatedAt: "desc" },
  });
}

// ── Submissions ──

// Grace period for network latency on the client's auto-submit.
const SUBMIT_GRACE_MS = 30_000;

/**
 * Server-side expiry (F-07). An IN_PROGRESS attempt whose time limit or exam
 * window has passed is finalised as SUBMITTED with the answers saved so far,
 * so it can be graded instead of staying open forever. Never touches graded
 * or already submitted attempts.
 */
async function finalizeExpiredAttempts(
  instance: { id: string; timeLimitMinutes: number | null; endDate: Date },
  studentProfileId?: string
) {
  const open = await db.examSubmission.findMany({
    where: {
      instanceId: instance.id,
      status: "IN_PROGRESS",
      ...(studentProfileId ? { studentId: studentProfileId } : {}),
    },
    select: { id: true, startedAt: true },
  });
  const now = Date.now();
  for (const sub of open) {
    const limitEnd =
      instance.timeLimitMinutes && sub.startedAt
        ? new Date(sub.startedAt.getTime() + instance.timeLimitMinutes * 60_000)
        : null;
    const deadline =
      limitEnd && limitEnd < instance.endDate ? limitEnd : instance.endDate;
    if (now > deadline.getTime() + SUBMIT_GRACE_MS) {
      await db.examSubmission.updateMany({
        where: { id: sub.id, status: "IN_PROGRESS" },
        data: { status: "SUBMITTED", submittedAt: deadline },
      });
    }
  }
}

function isAcceptingSubmissions(
  instance: { status: string; startDate: Date; endDate: Date },
  now = new Date()
) {
  return (
    (instance.status === "PUBLISHED" || instance.status === "IN_PROGRESS") &&
    now >= instance.startDate &&
    now <= instance.endDate
  );
}

async function buildQuestionOrder(
  templateId: string,
  poolConfig: unknown,
  shuffle: boolean
): Promise<string[] | undefined> {
  if (!poolConfig && !shuffle) return undefined;

  const questions = await db.examQuestion.findMany({
    where: { templateId },
    orderBy: { order: "asc" },
    select: { id: true, tags: true },
  });

  let selectedIds = questions.map((q) => q.id);

  const pool = poolConfig as { pick: number; tags?: string[] } | null;
  if (pool) {
    let candidates = questions;
    if (pool.tags && pool.tags.length > 0) {
      candidates = questions.filter((q) =>
        q.tags.some((t) => pool.tags!.includes(t))
      );
    }
    selectedIds = shuffleArray(candidates.map((q) => q.id)).slice(0, pool.pick);
  }

  if (shuffle) {
    selectedIds = shuffleArray(selectedIds);
  }

  return selectedIds;
}

export async function getOrCreateSubmission(instanceId: string, studentProfileId: string) {
  const instance = await db.examInstance.findUniqueOrThrow({
    where: { id: instanceId },
    select: {
      id: true,
      shuffleQuestions: true,
      poolConfig: true,
      maxAttempts: true,
      templateId: true,
      status: true,
      startDate: true,
      endDate: true,
      timeLimitMinutes: true,
    },
  });

  await finalizeExpiredAttempts(instance, studentProfileId);

  const now = new Date();
  const accepting = isAcceptingSubmissions(instance, now);

  let latestAttempt = await db.examSubmission.findFirst({
    where: { instanceId, studentId: studentProfileId },
    orderBy: { attemptNumber: "desc" },
  });

  // The timer starts when the questions are first shown (F-07).
  if (latestAttempt?.status === "NOT_STARTED" && accepting) {
    latestAttempt = await db.examSubmission.update({
      where: { id: latestAttempt.id },
      data: { status: "IN_PROGRESS", startedAt: now },
    });
  }

  if (latestAttempt) {
    return db.examSubmission.findUniqueOrThrow({
      where: { id: latestAttempt.id },
      include: {
        answers: { include: { question: true } },
        instance: {
          include: {
            template: {
              include: {
                questions: {
                  orderBy: { order: "asc" },
                  include: {
                    fromSurah: { select: { number: true, nameAr: true, nameEn: true } },
                    toSurah: { select: { number: true, nameAr: true, nameEn: true } },
                  },
                },
              },
            },
          },
        },
      },
    });
  }

  const questionOrder = await buildQuestionOrder(instance.templateId, instance.poolConfig, instance.shuffleQuestions);

  try {
    return await createFirstAttempt(instanceId, studentProfileId, questionOrder, accepting ? now : null);
  } catch (error: unknown) {
    // A concurrent request created attempt 1 first: return that one.
    if ((error as { code?: string }).code === "P2002") {
      return getOrCreateSubmission(instanceId, studentProfileId);
    }
    throw error;
  }
}

function createFirstAttempt(
  instanceId: string,
  studentProfileId: string,
  questionOrder: string[] | undefined,
  startedAt: Date | null
) {
  return db.examSubmission.create({
    data: {
      instanceId,
      studentId: studentProfileId,
      attemptNumber: 1,
      questionOrder,
      ...(startedAt ? { status: "IN_PROGRESS" as const, startedAt } : {}),
    },
    include: {
      answers: { include: { question: true } },
      instance: {
        include: {
          template: {
            include: {
              questions: {
                orderBy: { order: "asc" },
                include: {
                  fromSurah: { select: { number: true, nameAr: true, nameEn: true } },
                  toSurah: { select: { number: true, nameAr: true, nameEn: true } },
                },
              },
            },
          },
        },
      },
    },
  });
}

export async function createRetakeSubmission(instanceId: string, studentProfileId: string) {
  const instance = await db.examInstance.findUniqueOrThrow({
    where: { id: instanceId },
    select: {
      maxAttempts: true,
      shuffleQuestions: true,
      poolConfig: true,
      templateId: true,
      status: true,
      startDate: true,
      endDate: true,
    },
  });

  if (!["PUBLISHED", "IN_PROGRESS"].includes(instance.status)) {
    throw new Error("Exam is not accepting submissions");
  }

  const now = new Date();
  if (now < instance.startDate || now > instance.endDate) {
    throw new Error("Exam is not within the submission window");
  }

  const latestSubmission = await db.examSubmission.findFirst({
    where: { instanceId, studentId: studentProfileId },
    orderBy: { attemptNumber: "desc" },
    select: { attemptNumber: true, status: true },
  });

  if (!latestSubmission || latestSubmission.status !== "GRADED") {
    throw new Error("Current attempt must be graded before retaking");
  }

  const maxAttempts = instance.maxAttempts ?? 1;
  if (latestSubmission.attemptNumber >= maxAttempts) {
    throw new Error("Maximum attempts reached");
  }

  const questionOrder = await buildQuestionOrder(
    instance.templateId,
    instance.poolConfig,
    instance.shuffleQuestions
  );

  const MAX_RETRIES = 3;
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      return await db.examSubmission.create({
        data: {
          instanceId,
          studentId: studentProfileId,
          attemptNumber: latestSubmission.attemptNumber + 1 + attempt,
          questionOrder,
        },
      });
    } catch (error: unknown) {
      const prismaError = error as { code?: string };
      if (prismaError.code === "P2002" && attempt < MAX_RETRIES - 1) {
        continue;
      }
      throw error;
    }
  }
  throw new Error("Failed to create retake submission after maximum retries");
}

export async function getBestSubmission(instanceId: string, studentId: string) {
  const submissions = await db.examSubmission.findMany({
    where: { instanceId, studentId, status: "GRADED" },
    orderBy: { totalScore: "desc" },
    take: 1,
    select: { totalScore: true, passed: true, attemptNumber: true },
  });
  return submissions[0] ?? null;
}

export async function saveAnswers(
  instanceId: string,
  studentProfileId: string,
  answersJson: string,
  shouldSubmit: boolean,
  actorId: string
) {
  let answers: { questionId: string; answer: string | null }[];
  try {
    answers = JSON.parse(answersJson);
  } catch {
    throw new Error("Invalid JSON format for answers");
  }

  const instance = await db.examInstance.findUniqueOrThrow({
    where: { id: instanceId },
    include: {
      template: {
        include: { questions: { select: { id: true, type: true, options: true, points: true } } },
      },
    },
  });

  const now = new Date();
  if (now < instance.startDate || now > instance.endDate) {
    throw new Error("Exam is not within the submission window");
  }
  if (instance.status !== "PUBLISHED" && instance.status !== "IN_PROGRESS") {
    throw new Error("Exam is not accepting submissions");
  }

  // Only the latest attempt can be written to. A new attempt is created only
  // by createRetakeSubmission, which enforces maxAttempts (F-05).
  let submission = await db.examSubmission.findFirst({
    where: { instanceId, studentId: studentProfileId },
    orderBy: { attemptNumber: "desc" },
  });

  if (!submission) {
    const questionOrder = await buildQuestionOrder(
      instance.templateId,
      instance.poolConfig,
      instance.shuffleQuestions
    );
    try {
      submission = await db.examSubmission.create({
        data: {
          instanceId,
          studentId: studentProfileId,
          status: "IN_PROGRESS",
          startedAt: now,
          attemptNumber: 1,
          questionOrder,
        },
      });
    } catch (error: unknown) {
      if ((error as { code?: string }).code !== "P2002") throw error;
      submission = await db.examSubmission.findFirstOrThrow({
        where: { instanceId, studentId: studentProfileId },
        orderBy: { attemptNumber: "desc" },
      });
    }
  }

  if (submission.status === "SUBMITTED" || submission.status === "GRADED") {
    throw new Error("Exam already submitted");
  }

  if (submission.status === "NOT_STARTED") {
    submission = await db.examSubmission.update({
      where: { id: submission.id },
      data: { status: "IN_PROGRESS", startedAt: now },
    });
  }

  if (instance.timeLimitMinutes && submission.startedAt) {
    const limitEnd = new Date(
      submission.startedAt.getTime() + instance.timeLimitMinutes * 60_000
    );
    if (now.getTime() > limitEnd.getTime() + SUBMIT_GRACE_MS) {
      // Finalise with the answers saved before the deadline.
      await db.examSubmission.updateMany({
        where: { id: submission.id, status: "IN_PROGRESS" },
        data: { status: "SUBMITTED", submittedAt: limitEnd },
      });
      throw new Error("Time limit exceeded");
    }
  }

  // Answers count only for questions served in this attempt.
  const questionMap = new Map(
    servedQuestions(instance.template.questions, submission.questionOrder).map(
      (q) => [q.id, q]
    )
  );

  await db.$transaction(
    answers
      .filter((ans) => questionMap.has(ans.questionId))
      .map((ans) => {
        const question = questionMap.get(ans.questionId)!;

        let isCorrect: boolean | null = null;
        let autoScore: number | null = null;

        if (question.type === "MULTIPLE_CHOICE" || question.type === "TRUE_FALSE") {
          const opts = question.options as { label: string; isCorrect: boolean }[];
          if (opts && ans.answer !== null) {
            const idx = parseInt(ans.answer, 10);
            isCorrect = opts[idx]?.isCorrect ?? false;
            autoScore = isCorrect ? question.points : 0;
          }
        }

        return db.examAnswer.upsert({
          where: {
            submissionId_questionId: {
              submissionId: submission.id,
              questionId: ans.questionId,
            },
          },
          update: {
            answer: ans.answer,
            isCorrect,
            score: autoScore,
          },
          create: {
            submissionId: submission.id,
            questionId: ans.questionId,
            answer: ans.answer,
            isCorrect,
            score: autoScore,
          },
        });
      }),
  );

  if (shouldSubmit) {
    const submitted = await db.examSubmission.updateMany({
      where: { id: submission.id, status: "IN_PROGRESS" },
      data: { status: "SUBMITTED", submittedAt: now },
    });
    if (submitted.count === 0) {
      throw new Error("Exam already submitted");
    }

    const moderatorUserId = await db.group.findUnique({
      where: { id: instance.groupId },
      select: { moderator: { select: { userId: true } } },
    });

    if (moderatorUserId?.moderator?.userId) {
      const student = await db.user.findUnique({
        where: { id: actorId },
        select: { name: true, nameAr: true },
      });
      await createNotification({
        recipientId: moderatorUserId.moderator.userId,
        type: "EXAM_SUBMITTED",
        title: `${student?.nameAr || student?.name} submitted exam: ${instance.template.title}`,
      });
    }
  }

  await createAuditLog({
    actorId,
    action: shouldSubmit ? "exam_submission.submit" : "exam_submission.save",
    entityType: "ExamSubmission",
    entityId: submission.id,
    metadata: { instanceId },
  });

  return submission;
}

export async function getSubmissionForGrading(submissionId: string) {
  return db.examSubmission.findUnique({
    where: { id: submissionId },
    include: {
      student: {
        include: { user: { select: { id: true, name: true, nameAr: true } } },
      },
      instance: {
        include: {
          template: {
            include: {
              questions: {
                orderBy: { order: "asc" },
                include: {
                  fromSurah: { select: { number: true, nameAr: true, nameEn: true } },
                  toSurah: { select: { number: true, nameAr: true, nameEn: true } },
                },
              },
            },
          },
        },
      },
      answers: {
        include: { question: true },
      },
    },
  });
}

export async function gradeSubmission(input: GradeSubmissionInput, actorId: string) {
  let grades: {
    questionId: string;
    score: number;
    moderatorNotes?: string;
    recitationResult?: string;
    tajweedNotes?: string;
    fluencyNotes?: string;
  }[];
  try {
    grades = JSON.parse(input.grades);
  } catch {
    throw new Error("Invalid JSON format for grades");
  }

  const submission = await db.examSubmission.findUniqueOrThrow({
    where: { id: input.submissionId },
    include: {
      instance: {
        include: {
          template: {
            select: {
              passingScore: true,
              title: true,
              questions: { select: { id: true, points: true } },
            },
          },
        },
      },
      student: { select: { userId: true } },
    },
  });

  if (submission.status !== "SUBMITTED") {
    throw new Error("Submission is not in SUBMITTED status");
  }

  const served = servedQuestions(
    submission.instance.template.questions,
    submission.questionOrder
  );
  // F-08: 0 <= score <= points, and only for questions in this attempt.
  validateGrades(served, grades);

  const { percentage, passed } = await db.$transaction(async (tx) => {
    for (const grade of grades) {
      const feedback = {
        score: grade.score,
        moderatorNotes: grade.moderatorNotes || null,
        recitationResult: grade.recitationResult || null,
        tajweedNotes: grade.tajweedNotes || null,
        fluencyNotes: grade.fluencyNotes || null,
      };
      // F-02: recitation and unanswered questions have no answer row yet.
      await tx.examAnswer.upsert({
        where: {
          submissionId_questionId: {
            submissionId: input.submissionId,
            questionId: grade.questionId,
          },
        },
        update: feedback,
        create: {
          submissionId: input.submissionId,
          questionId: grade.questionId,
          answer: null,
          ...feedback,
        },
      });
    }

    const allAnswers = await tx.examAnswer.findMany({
      where: { submissionId: input.submissionId },
      select: { questionId: true, score: true },
    });

    // F-06: denominator is the points of the questions served in this attempt.
    const result = computeResult(
      served,
      allAnswers,
      submission.instance.template.passingScore
    );

    const graded = await tx.examSubmission.updateMany({
      where: { id: input.submissionId, status: "SUBMITTED" },
      data: {
        status: "GRADED",
        gradedAt: new Date(),
        totalScore: result.percentage,
        passed: result.passed,
      },
    });
    if (graded.count === 0) {
      throw new Error("Submission is not in SUBMITTED status");
    }

    return result;
  });

  await createNotification({
    recipientId: submission.student.userId,
    type: "EXAM_GRADED",
    title: `Your exam has been graded: ${submission.instance.template.title}`,
  });

  await createAuditLog({
    actorId,
    action: "exam_submission.grade",
    entityType: "ExamSubmission",
    entityId: input.submissionId,
    metadata: { totalScore: Math.round(percentage * 100) / 100, passed },
  });
}

// ── Student queries ──

export async function getStudentInstances(studentProfileId: string) {
  const groups = await db.groupStudent.findMany({
    where: { studentId: studentProfileId },
    select: { groupId: true },
  });
  const groupIds = groups.map((g) => g.groupId);

  const instances = await db.examInstance.findMany({
    where: {
      groupId: { in: groupIds },
      status: { in: ["PUBLISHED", "IN_PROGRESS", "COMPLETED"] },
    },
    include: {
      template: { select: { title: true } },
      group: { select: { name: true } },
      submissions: {
        where: { studentId: studentProfileId },
        select: {
          status: true,
          totalScore: true,
          passed: true,
          attemptNumber: true,
        },
        orderBy: { attemptNumber: "desc" },
      },
    },
    orderBy: { startDate: "desc" },
  });

  return instances.map((inst) => {
    const allAttempts = inst.submissions;
    const gradedAttempts = allAttempts.filter((s) => s.status === "GRADED");
    const bestGraded = gradedAttempts.length > 0
      ? gradedAttempts.reduce((best, s) =>
          (s.totalScore ?? 0) > (best.totalScore ?? 0) ? s : best
        )
      : null;
    const latestAttempt = allAttempts[0];

    return {
      ...inst,
      bestScore: bestGraded?.totalScore ?? null,
      bestPassed: bestGraded?.passed ?? null,
      totalAttempts: allAttempts.length,
      maxAttempts: inst.maxAttempts,
      latestStatus: latestAttempt?.status ?? "NOT_STARTED",
      timeLimitMinutes: inst.timeLimitMinutes,
    };
  });
}

export async function duplicateTemplate(templateId: string, actorId: string) {
  const original = await db.examTemplate.findUniqueOrThrow({
    where: { id: templateId },
    include: { questions: { orderBy: { order: "asc" } } },
  });

  return db.$transaction(async (tx) => {
    const newTemplate = await tx.examTemplate.create({
      data: {
        title: `${original.title} (copy)`,
        description: original.description,
        passingScore: original.passingScore,
        totalPoints: original.totalPoints,
        createdById: actorId,
      },
    });

    if (original.questions.length > 0) {
      await tx.examQuestion.createMany({
        data: original.questions.map((q) => ({
          templateId: newTemplate.id,
          type: q.type,
          text: q.text,
          points: q.points,
          order: q.order,
          options: q.options || undefined,
          correctAnswer: q.correctAnswer,
          tags: q.tags,
          fromSurahNumber: q.fromSurahNumber,
          fromAyah: q.fromAyah,
          toSurahNumber: q.toSurahNumber,
          toAyah: q.toAyah,
        })),
      });
    }

    await createAuditLog({
      actorId,
      action: "exam_template.duplicate",
      entityType: "ExamTemplate",
      entityId: newTemplate.id,
      metadata: { originalId: templateId, title: newTemplate.title },
    });

    return newTemplate;
  });
}
