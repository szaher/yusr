import type { User } from "next-auth";
import type { JWT } from "next-auth/jwt";
import { db } from "@/server/db/client";

// How often a session re-reads role, status and tokenVersion from the DB.
export const SESSION_RECHECK_MS = 60 * 1000;

/**
 * Auth.js jwt callback. Returning null ends the session (Auth.js clears the
 * cookie), which happens when the user no longer exists or its tokenVersion
 * changed (password change, suspension).
 */
export async function refreshSessionToken({
  token,
  user,
}: {
  token: JWT;
  user?: User | null;
}): Promise<JWT | null> {
  if (user) {
    token.id = user.id;
    token.role = user.role;
    token.locale = user.locale;
    token.accountStatus = user.accountStatus;
    token.tokenVersion = user.tokenVersion;
    token.lastChecked = Date.now();
    return token;
  }

  // A token without a user id is never valid (older releases produced such
  // half-revoked tokens).
  if (!token.id) return null;

  const lastChecked = (token.lastChecked as number) || 0;
  if (Date.now() - lastChecked > SESSION_RECHECK_MS) {
    const dbUser = await db.user.findUnique({
      where: { id: token.id as string },
      select: { accountStatus: true, tokenVersion: true, role: { select: { name: true } } },
    });
    if (!dbUser || dbUser.tokenVersion !== token.tokenVersion) {
      return null;
    }
    token.role = dbUser.role.name;
    token.accountStatus = dbUser.accountStatus;
    token.lastChecked = Date.now();
  }

  return token;
}
