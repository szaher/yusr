import { describe, it, expect, afterAll } from "vitest";
import { db } from "@/server/db/client";
import {
  issuePasswordResetToken,
  consumeResetToken,
  isResetTokenValid,
  hashResetToken,
  SELF_SERVICE_TTL_MS,
} from "@/server/services/password-reset";
import { createUser } from "./fixtures";

// Regression tests for F-12: tokens hashed at rest, single use, expiry.
afterAll(async () => {
  await db.$disconnect();
});

describe("password reset tokens", () => {
  it("stores only the hash and resets the password exactly once", async () => {
    const user = await createUser("student");
    await db.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 5, lockedUntil: new Date(Date.now() + 600_000) },
    });

    const raw = await issuePasswordResetToken(user.id, SELF_SERVICE_TTL_MS);
    const stored = await db.passwordResetToken.findFirstOrThrow({ where: { userId: user.id } });
    expect(stored.token).toBe(hashResetToken(raw));
    expect(stored.token).not.toBe(raw);
    expect(await isResetTokenValid(raw)).toBe(true);

    expect(await consumeResetToken(raw, "new-hash")).toBe(true);
    expect(await consumeResetToken(raw, "second-hash")).toBe(false);

    const after = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(after.passwordHash).toBe("new-hash");
    expect(after.tokenVersion).toBe(user.tokenVersion + 1);
    expect(after.failedLoginAttempts).toBe(0);
    expect(after.lockedUntil).toBeNull();
    expect(await isResetTokenValid(raw)).toBe(false);
  });

  it("rejects expired and replaced tokens", async () => {
    const user = await createUser("student");
    const expired = await issuePasswordResetToken(user.id, -1000);
    expect(await consumeResetToken(expired, "x")).toBe(false);

    const first = await issuePasswordResetToken(user.id, SELF_SERVICE_TTL_MS);
    const second = await issuePasswordResetToken(user.id, SELF_SERVICE_TTL_MS);
    expect(await isResetTokenValid(first)).toBe(false);
    expect(await isResetTokenValid(second)).toBe(true);
  });
});
