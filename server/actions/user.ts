"use server";

import { requirePermission } from "@/server/permissions";
import { PERMISSIONS } from "@/lib/constants/permissions";
import { auth } from "@/server/auth/config";
import {
  createModerator,
  updateAccountStatus,
  promoteToModerator,
} from "@/server/services/user";
import {
  createModeratorSchema,
  updateAccountStatusSchema,
} from "@/lib/validations/user";
import { revalidatePath } from "next/cache";
import { logger } from "@/server/lib/logger";
import { db } from "@/server/db/client";
import { createAuditLog } from "@/server/services/audit-log";
import {
  issuePasswordResetToken,
  ADMIN_ISSUED_TTL_MS,
} from "@/server/services/password-reset";

export async function createModeratorAction(formData: FormData) {
  await requirePermission(PERMISSIONS.MODERATORS_ASSIGN);

  const session = await auth();
  if (!session?.user) throw new Error("Not authenticated");

  const parsed = createModeratorSchema.safeParse(
    Object.fromEntries(formData.entries())
  );
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "validationError" };
  }

  try {
    await createModerator(parsed.data, session.user.id);
    revalidatePath("/ar/admin/users");
    revalidatePath("/en/admin/users");
    return { success: true };
  } catch (e) {
    if (e instanceof Error && e.message === "Email already registered") {
      return { error: "emailExists" };
    }
    logger.error({ err: e instanceof Error ? e.message : String(e), action: "createModeratorAction" }, "Action failed");
    return { error: "unknownError" };
  }
}

export async function promoteToModeratorAction(formData: FormData) {
  await requirePermission(PERMISSIONS.MODERATORS_ASSIGN);

  const session = await auth();
  if (!session?.user) throw new Error("Not authenticated");

  const userId = formData.get("userId") as string;
  if (!userId) return { error: "validationError" };

  try {
    await promoteToModerator(userId, session.user.id);
    revalidatePath("/ar/admin/users");
    revalidatePath("/en/admin/users");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "unknownError" };
  }
}

export async function updateAccountStatusAction(formData: FormData) {
  await requirePermission(PERMISSIONS.USERS_BAN);

  const session = await auth();
  if (!session?.user) throw new Error("Not authenticated");

  const parsed = updateAccountStatusSchema.safeParse(
    Object.fromEntries(formData.entries())
  );
  if (!parsed.success) return { error: "validationError" };

  await updateAccountStatus(
    parsed.data.userId,
    parsed.data.status,
    session.user.id
  );

  revalidatePath("/ar/admin/users");
  revalidatePath("/en/admin/users");
  return { success: true };
}

/**
 * Issues a one-time password reset link (valid 24h) for an administrator to
 * hand to the user out of band, until email delivery is configured (F-12).
 * The link replaces any earlier one; the action is audit-logged.
 */
export async function issuePasswordResetLinkAction(
  userId: string
): Promise<{ path?: string; error?: string }> {
  await requirePermission(PERMISSIONS.USERS_RESET_PASSWORD);

  const session = await auth();
  if (!session?.user) throw new Error("Not authenticated");

  if (typeof userId !== "string" || userId.length === 0) {
    return { error: "validationError" };
  }
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, locale: true },
  });
  if (!user) return { error: "notFound" };

  const token = await issuePasswordResetToken(user.id, ADMIN_ISSUED_TTL_MS);
  await createAuditLog({
    actorId: session.user.id,
    action: "user.password_reset_link_issued",
    entityType: "User",
    entityId: user.id,
  });

  return { path: `/${user.locale || "ar"}/reset-password/${token}` };
}
