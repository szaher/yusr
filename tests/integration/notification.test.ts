import { describe, it, expect, afterAll } from "vitest";
import { db } from "@/server/db/client";
import { markNotificationRead } from "@/server/services/notification";
import { createUser } from "./fixtures";

// Regression test for F-18: a user cannot mark someone else's notification read.
afterAll(async () => {
  await db.$disconnect();
});

describe("markNotificationRead", () => {
  it("only updates the caller's own notification", async () => {
    const owner = await createUser("student");
    const other = await createUser("student");
    const n = await db.notification.create({
      data: { recipientId: owner.id, type: "TEST", title: "synthetic" },
    });

    const foreign = await markNotificationRead(n.id, other.id);
    expect(foreign.count).toBe(0);
    expect((await db.notification.findUniqueOrThrow({ where: { id: n.id } })).read).toBe(false);

    const own = await markNotificationRead(n.id, owner.id);
    expect(own.count).toBe(1);
    expect((await db.notification.findUniqueOrThrow({ where: { id: n.id } })).read).toBe(true);
  });
});
