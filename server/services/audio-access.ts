import { db } from "@/server/db/client";
import { canAccessStudent, canAccessAssignment } from "@/server/permissions/ownership";

type Actor = { id: string; role: string };

/**
 * Decides whether `actor` may download the uploaded audio at `url`
 * (/api/files/audio/<uploaderUserId>/<file>). Allowed: admins, the uploader,
 * and people entitled to a record that references the file (the student the
 * voice note is for and that student's moderators; students assigned an
 * assignment that lists it as material).
 */
export async function canAccessAudio(
  actor: Actor,
  url: string,
  uploaderUserId: string
): Promise<boolean> {
  if (actor.role === "admin") return true;
  if (actor.id === uploaderUserId) return true;

  const sessionNotes = await db.sessionStudent.findMany({
    where: { voiceNoteUrl: url },
    select: { studentId: true, student: { select: { userId: true } } },
  });
  for (const note of sessionNotes) {
    if (note.student.userId === actor.id) return true;
    if (await canAccessStudent(actor, note.studentId)) return true;
  }

  const reviews = await db.memorizationReview.findMany({
    where: { voiceNoteUrl: url },
    select: { plan: { select: { studentId: true, student: { select: { userId: true } } } } },
  });
  for (const review of reviews) {
    if (review.plan.student.userId === actor.id) return true;
    if (await canAccessStudent(actor, review.plan.studentId)) return true;
  }

  const materials = await db.assignmentMaterial.findMany({
    where: { url },
    select: {
      assignment: {
        select: {
          id: true,
          targetType: true,
          targetId: true,
          createdById: true,
        },
      },
    },
  });
  for (const material of materials) {
    if (await canAccessAssignment(actor, material.assignment)) return true;
    const assigned = await db.studentAssignment.count({
      where: { assignmentId: material.assignment.id, student: { userId: actor.id } },
    });
    if (assigned > 0) return true;
  }

  return false;
}
