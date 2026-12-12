import { describe, it, expect, afterAll } from "vitest";
import { db } from "@/server/db/client";
import { canAccessAudio } from "@/server/services/audio-access";
import { createUser, createGroupWithStudents } from "./fixtures";

// Regression tests for F-04: who may download a recitation voice note.
afterAll(async () => {
  await db.$disconnect();
});

describe("canAccessAudio", () => {
  it("allows the student, their moderator and admins; denies other users", async () => {
    const a = await createGroupWithStudents(1);
    const b = await createGroupWithStudents(1);
    const admin = await createUser("admin");
    const student = a.students[0];

    const session = await db.weeklySession.create({
      data: { groupId: a.group.id, moderatorId: a.moderatorProfile.id, date: new Date() },
    });
    const url = `/api/files/audio/${a.moderator.id}/note.webm`;
    await db.sessionStudent.create({
      data: { sessionId: session.id, studentId: student.profile.id, voiceNoteUrl: url },
    });

    const actor = (u: { id: string }, role: string) => ({ id: u.id, role });
    expect(await canAccessAudio(actor(a.moderator, "moderator"), url, a.moderator.id)).toBe(true);
    expect(await canAccessAudio(actor(student.user, "student"), url, a.moderator.id)).toBe(true);
    expect(await canAccessAudio(actor(admin, "admin"), url, a.moderator.id)).toBe(true);

    expect(await canAccessAudio(actor(b.students[0].user, "student"), url, a.moderator.id)).toBe(false);
    expect(await canAccessAudio(actor(b.moderator, "moderator"), url, a.moderator.id)).toBe(false);
  });

  it("denies everyone but the uploader and admins for an unreferenced file", async () => {
    const a = await createGroupWithStudents(1);
    const url = `/api/files/audio/${a.moderator.id}/orphan.webm`;
    expect(await canAccessAudio({ id: a.students[0].user.id, role: "student" }, url, a.moderator.id)).toBe(false);
    expect(await canAccessAudio({ id: a.moderator.id, role: "moderator" }, url, a.moderator.id)).toBe(true);
  });
});
