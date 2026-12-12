import { randomBytes } from "crypto";
import { db } from "@/server/db/client";
import type { QuestionType } from "@/prisma/generated/prisma/enums";

/** Synthetic fixtures only; every run uses fresh unique identifiers. */
const tag = () => randomBytes(5).toString("hex");

async function roleId(name: string) {
  return (await db.role.findUniqueOrThrow({ where: { name } })).id;
}

export async function createUser(role: "admin" | "moderator" | "student" | "support") {
  const t = tag();
  return db.user.create({
    data: {
      email: `it-${role}-${t}@example.test`,
      passwordHash: "x",
      name: `IT ${role} ${t}`,
      roleId: await roleId(role),
      accountStatus: "ACTIVE",
    },
  });
}

/** A moderator with one group containing `studentCount` students. */
export async function createGroupWithStudents(studentCount = 1) {
  const moderator = await createUser("moderator");
  const moderatorProfile = await db.moderatorProfile.create({ data: { userId: moderator.id } });
  const level = await db.level.create({ data: { nameAr: `IT level ${tag()}` } });
  const klass = await db.class.create({ data: { name: `IT class ${tag()}`, levelId: level.id } });
  const group = await db.group.create({
    data: { name: `IT group ${tag()}`, classId: klass.id, moderatorId: moderatorProfile.id },
  });
  const students = [];
  for (let i = 0; i < studentCount; i++) {
    const user = await createUser("student");
    const profile = await db.studentProfile.create({ data: { userId: user.id } });
    await db.groupStudent.create({ data: { groupId: group.id, studentId: profile.id } });
    students.push({ user, profile });
  }
  return { moderator, moderatorProfile, group, students };
}

type Q = { type: QuestionType; points: number; options?: { label: string; isCorrect: boolean }[] };

export const mcQuestion = (points = 1): Q => ({
  type: "MULTIPLE_CHOICE",
  points,
  // Synthetic placeholder options; not academic content.
  options: [
    { label: "option-1", isCorrect: true },
    { label: "option-2", isCorrect: false },
  ],
});

export async function createExam(opts: {
  groupId: string;
  createdById: string;
  questions: Q[];
  maxAttempts?: number;
  poolPick?: number;
  timeLimitMinutes?: number;
  passingScore?: number;
}) {
  const template = await db.examTemplate.create({
    data: {
      title: `IT exam ${tag()}`,
      passingScore: opts.passingScore ?? 60,
      totalPoints: opts.questions.reduce((s, q) => s + q.points, 0),
      createdById: opts.createdById,
      questions: {
        create: opts.questions.map((q, i) => ({
          type: q.type,
          text: `IT question ${i + 1}`,
          points: q.points,
          order: i,
          options: q.options,
        })),
      },
    },
    include: { questions: { orderBy: { order: "asc" } } },
  });
  const instance = await db.examInstance.create({
    data: {
      templateId: template.id,
      groupId: opts.groupId,
      status: "PUBLISHED",
      createdById: opts.createdById,
      startDate: new Date(Date.now() - 86_400_000),
      endDate: new Date(Date.now() + 86_400_000),
      maxAttempts: opts.maxAttempts ?? 1,
      timeLimitMinutes: opts.timeLimitMinutes,
      poolConfig: opts.poolPick ? { pick: opts.poolPick } : undefined,
    },
  });
  return { template, instance };
}
