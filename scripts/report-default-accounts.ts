/**
 * Read-only report of accounts that still accept a password published by
 * earlier releases (admin123456 / demo123456). It changes nothing: an operator
 * decides whether to reset or deactivate each account from Admin -> Users.
 *
 * Usage (inside the app container or with DATABASE_URL set):
 *   npx tsx scripts/report-default-accounts.ts
 * Exit code 1 when at least one such account is ACTIVE.
 */
import "dotenv/config";
import { PrismaClient } from "../prisma/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { verifyPassword } from "../server/auth/password";

const PUBLISHED_PASSWORDS = ["admin123456", "demo123456"];

async function main() {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  try {
    const users = await prisma.user.findMany({
      select: {
        email: true,
        accountStatus: true,
        passwordHash: true,
        role: { select: { name: true } },
      },
    });

    let activeHits = 0;
    let hits = 0;
    for (const user of users) {
      for (const password of PUBLISHED_PASSWORDS) {
        if (await verifyPassword(password, user.passwordHash)) {
          hits++;
          if (user.accountStatus === "ACTIVE") activeHits++;
          console.log(
            `PUBLISHED PASSWORD  ${user.email}  role=${user.role.name}  status=${user.accountStatus ?? "PENDING"}`
          );
          break;
        }
      }
    }

    console.log(
      `Checked ${users.length} accounts: ${hits} accept a published password (${activeHits} active).`
    );
    process.exitCode = activeHits > 0 ? 1 : 0;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 2;
});
