import { describe, it, expect, vi, beforeEach } from "vitest";
import { hasPermission, getPermissionsForUser } from "../check";

vi.mock("@/server/db/client", () => ({
  db: {
    user: {
      findUnique: vi.fn(),
    },
  },
}));

import { db } from "@/server/db/client";

const findUnique = vi.mocked(db.user.findUnique);

type Override = { granted: boolean; key: string };

// Shape returned by the `include` used in getPermissionsForUser.
function userWith(rolePerms: string[], overrides: Override[] = []) {
  return {
    id: "user1",
    roleId: "role1",
    role: {
      name: "role",
      permissions: rolePerms.map((key) => ({ permission: { key } })),
    },
    permissionOverrides: overrides.map((o) => ({
      granted: o.granted,
      permission: { key: o.key },
    })),
  } as unknown as Awaited<ReturnType<typeof db.user.findUnique>>;
}

describe("hasPermission", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns true when role has the permission", async () => {
    findUnique.mockResolvedValue(userWith(["users.approve"]));
    await expect(hasPermission("user1", "users.approve")).resolves.toBe(true);
  });

  it("returns false when role lacks the permission and no override", async () => {
    findUnique.mockResolvedValue(userWith([]));
    await expect(hasPermission("user1", "users.approve")).resolves.toBe(false);
  });

  it("override granted=true overrides role denial", async () => {
    findUnique.mockResolvedValue(
      userWith([], [{ granted: true, key: "users.approve" }])
    );
    await expect(hasPermission("user1", "users.approve")).resolves.toBe(true);
  });

  it("override granted=false overrides role permission", async () => {
    findUnique.mockResolvedValue(
      userWith(["users.approve"], [{ granted: false, key: "users.approve" }])
    );
    await expect(hasPermission("user1", "users.approve")).resolves.toBe(false);
  });

  it("returns no permissions for an unknown user", async () => {
    findUnique.mockResolvedValue(null);
    await expect(getPermissionsForUser("missing")).resolves.toEqual([]);
  });
});
