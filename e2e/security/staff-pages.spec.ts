import { test, expect, loginWith } from "../fixtures";

// Regression tests for audit finding F-03: staff pages must deny learners, and
// moderators must only see students in their own groups. Uses the synthetic
// demo accounts seeded for E2E (SEED_DEMO_DATA=basic).
test.use({ storageState: { cookies: [], origins: [] } });

const STAFF_PAGES = [
  "/ar/admin/users",
  "/ar/admin/enrollment",
  "/ar/admin/audit-logs",
  "/ar/admin/settings",
  "/ar/admin/feature-flags",
  "/ar/admin/dashboard",
  "/ar/moderator/students",
  "/ar/support/dashboard",
];

test.describe("F-03 staff pages deny learners", () => {
  for (const path of STAFF_PAGES) {
    test(`student is redirected away from ${path}`, async ({ page, loginAs }) => {
      await loginAs(page, "student");
      const response = await page.goto(path);
      await page.waitForURL((url) => url.pathname.includes("/student/"), {
        timeout: 15000,
      });
      expect(response?.status()).toBeLessThan(500);
      expect(page.url()).toContain("/ar/student/dashboard");
    });
  }
});

test.describe("F-03 moderator object-level isolation", () => {
  async function studentProfileId(
    db: { query: (sql: string, params: unknown[]) => Promise<{ rows: { id: string; name: string }[] }> },
    email: string
  ) {
    const res = await db.query(
      `SELECT sp.id, u.name FROM "StudentProfile" sp JOIN "User" u ON u.id = sp."userId" WHERE u.email = $1`,
      [email]
    );
    return res.rows[0];
  }

  test("moderator cannot open attendance of a student outside their groups", async ({ page, db }) => {
    // student@ is in moderator@'s group, not moderator2@'s.
    const victim = await studentProfileId(db, "student@yusr.academy");
    await loginWith(page, "moderator2@yusr.academy", "demo123456");

    // The segment has a loading boundary, so the not-found UI is streamed
    // with HTTP 200; assert on content instead of status.
    await page.goto(`/ar/moderator/attendance/${victim.id}`);
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(victim.name)).toHaveCount(0);
  });

  test("moderator cannot open memorization of a student outside their groups", async ({ page, db }) => {
    const victim = await studentProfileId(db, "student@yusr.academy");
    await loginWith(page, "moderator2@yusr.academy", "demo123456");

    await page.goto(`/ar/moderator/memorization/${victim.id}`);
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(victim.name)).toHaveCount(0);
  });

  test("moderator can open attendance of their own student", async ({ page, db }) => {
    const own = await studentProfileId(db, "student@yusr.academy");
    await loginWith(page, "moderator@yusr.academy", "demo123456");

    await page.goto(`/ar/moderator/attendance/${own.id}`);
    await expect(page.getByText(own.name).first()).toBeVisible();
  });
});
