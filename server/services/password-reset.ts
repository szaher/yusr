import { createHash } from "crypto";
import { db } from "@/server/db/client";
import { generateResetToken } from "@/server/auth/password";

/**
 * Password reset tokens are stored as SHA-256 hashes, so a database leak does
 * not yield usable reset links (F-12). Tokens issued before this change were
 * stored in plain text and simply stop matching; they expired within an hour.
 */
export function hashResetToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export const SELF_SERVICE_TTL_MS = 60 * 60 * 1000; // 1 hour
export const ADMIN_ISSUED_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

/** Replaces any outstanding token for the user and returns the raw token. */
export async function issuePasswordResetToken(userId: string, ttlMs: number): Promise<string> {
  const rawToken = generateResetToken();
  await db.$transaction([
    db.passwordResetToken.deleteMany({ where: { userId } }),
    db.passwordResetToken.create({
      data: {
        userId,
        token: hashResetToken(rawToken),
        expiresAt: new Date(Date.now() + ttlMs),
      },
    }),
  ]);
  return rawToken;
}

export async function isResetTokenValid(rawToken: string): Promise<boolean> {
  const record = await db.passwordResetToken.findUnique({
    where: { token: hashResetToken(rawToken) },
    select: { usedAt: true, expiresAt: true },
  });
  return !!record && !record.usedAt && record.expiresAt > new Date();
}

/**
 * Sets the new password if the token is valid and unused, exactly once.
 * Ends existing sessions and clears any login lockout.
 */
export async function consumeResetToken(rawToken: string, newPasswordHash: string): Promise<boolean> {
  const tokenHash = hashResetToken(rawToken);
  return db.$transaction(async (tx) => {
    const record = await tx.passwordResetToken.findUnique({
      where: { token: tokenHash },
      select: { id: true, userId: true },
    });
    if (!record) return false;

    const claimed = await tx.passwordResetToken.updateMany({
      where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (claimed.count === 0) return false;

    await tx.user.update({
      where: { id: record.userId },
      data: {
        passwordHash: newPasswordHash,
        tokenVersion: { increment: 1 },
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
    return true;
  });
}
