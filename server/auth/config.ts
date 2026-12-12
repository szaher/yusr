import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import {
  rateLimit,
  clientIpFromHeaders,
  loginAttemptsPerMinute,
} from "@/server/lib/rate-limit";
import { db } from "@/server/db/client";
import { verifyPassword } from "./password";
import { loginSchema } from "@/lib/validations/auth";
import { refreshSessionToken } from "./jwt";

/** Thrown from authorize so callers can tell throttling from bad credentials. */
export class LoginRateLimitedError extends CredentialsSignin {
  code = "rate_limited";
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  session: { strategy: "jwt", maxAge: 24 * 60 * 60 },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      credentials: {
        email: { type: "email" },
        password: { type: "password" },
      },
      async authorize(credentials, request) {
        // Enforced here, not only in loginAction, so the
        // /api/auth/callback/credentials endpoint is throttled too.
        const ip = clientIpFromHeaders(request.headers);
        if (!rateLimit(`login:${ip}`, loginAttemptsPerMinute(), 60_000).success) {
          throw new LoginRateLimitedError();
        }

        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const user = await db.user.findUnique({
          where: { email: parsed.data.email },
          include: { role: true },
        });

        if (!user) return null;

        if (user.lockedUntil && user.lockedUntil > new Date()) {
          return null;
        }

        const valid = await verifyPassword(
          parsed.data.password,
          user.passwordHash
        );

        if (!valid) {
          const attempts = user.failedLoginAttempts + 1;
          await db.user.update({
            where: { id: user.id },
            data: {
              failedLoginAttempts: attempts,
              lockedUntil: attempts >= 5
                ? new Date(Date.now() + 15 * 60 * 1000)
                : null,
            },
          });
          return null;
        }

        if (user.failedLoginAttempts > 0) {
          await db.user.update({
            where: { id: user.id },
            data: { failedLoginAttempts: 0, lockedUntil: null },
          });
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role.name,
          locale: user.locale,
          accountStatus: user.accountStatus,
          tokenVersion: user.tokenVersion,
        };
      },
    }),
  ],
  callbacks: {
    jwt: refreshSessionToken,
    async session({ session, token }) {
      session.user.id = token.id as string;
      session.user.role = token.role as string;
      session.user.locale = token.locale as string;
      session.user.accountStatus = token.accountStatus as string | null;
      return session;
    },
  },
});
