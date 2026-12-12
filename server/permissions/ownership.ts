import { db } from "@/server/db/client";

/**
 * Object-level checks for staff pages and file access. Admins see everything;
 * moderators only students and groups they are assigned to; everyone else
 * nothing.
 */
type Actor = { id: string; role: string };

export async function moderatesGroup(actor: Actor, groupId: string): Promise<boolean> {
  if (actor.role === "admin") return true;
  if (actor.role !== "moderator") return false;
  const count = await db.group.count({
    where: { id: groupId, moderator: { userId: actor.id } },
  });
  return count > 0;
}

export async function canAccessStudent(
  actor: Actor,
  studentProfileId: string
): Promise<boolean> {
  if (actor.role === "admin") return true;
  if (actor.role !== "moderator") return false;
  const count = await db.groupStudent.count({
    where: {
      studentId: studentProfileId,
      group: { moderator: { userId: actor.id } },
    },
  });
  return count > 0;
}

/** Group-targeted assignments are visible to that group's moderator. */
export async function canAccessAssignment(
  actor: Actor,
  assignment: { targetType: string; targetId: string; createdById: string }
): Promise<boolean> {
  if (actor.role === "admin") return true;
  if (actor.role !== "moderator") return false;
  if (assignment.createdById === actor.id) return true;
  return assignment.targetType === "GROUP" && moderatesGroup(actor, assignment.targetId);
}
