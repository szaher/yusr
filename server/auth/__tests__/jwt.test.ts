import { describe, it, expect, vi, beforeEach } from "vitest";
import type { JWT } from "next-auth/jwt";

vi.mock("@/server/db/client", () => ({
  db: { user: { findUnique: vi.fn() } },
}));

import { db } from "@/server/db/client";
import { refreshSessionToken, SESSION_RECHECK_MS } from "../jwt";

// Regression tests for F-16 (half-revoked sessions, slow revocation).
const findUnique = vi.mocked(db.user.findUnique);

const staleToken = (overrides: Partial<JWT> = {}): JWT =>
  ({
    id: "u1",
    role: "moderator",
    locale: "ar",
    accountStatus: "ACTIVE",
    tokenVersion: 1,
    lastChecked: Date.now() - SESSION_RECHECK_MS - 1,
    ...overrides,
  }) as JWT;

const dbUser = (tokenVersion: number, accountStatus = "ACTIVE", role = "moderator") =>
  ({ tokenVersion, accountStatus, role: { name: role } }) as unknown as Awaited<
    ReturnType<typeof db.user.findUnique>
  >;

describe("refreshSessionToken", () => {
  beforeEach(() => vi.clearAllMocks());

  it("ends the session when tokenVersion changed", async () => {
    findUnique.mockResolvedValue(dbUser(2));
    await expect(refreshSessionToken({ token: staleToken() })).resolves.toBeNull();
  });

  it("ends the session when the user no longer exists", async () => {
    findUnique.mockResolvedValue(null);
    await expect(refreshSessionToken({ token: staleToken() })).resolves.toBeNull();
  });

  it("ends a token that has no user id", async () => {
    await expect(refreshSessionToken({ token: staleToken({ id: "" }) })).resolves.toBeNull();
  });

  it("refreshes role and status after the recheck interval", async () => {
    findUnique.mockResolvedValue(dbUser(1, "BANNED", "student"));
    const token = await refreshSessionToken({ token: staleToken() });
    expect(token?.accountStatus).toBe("BANNED");
    expect(token?.role).toBe("student");
  });

  it("does not hit the database within the recheck interval", async () => {
    const token = await refreshSessionToken({ token: staleToken({ lastChecked: Date.now() }) });
    expect(token).not.toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });
});
