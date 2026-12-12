import { auth } from "./config";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";

async function getLocale(): Promise<string> {
  const cookieStore = await cookies();
  return cookieStore.get("NEXT_LOCALE")?.value || "ar";
}

export async function getSession() {
  return auth();
}

export async function requireAuth() {
  const session = await auth();
  if (!session?.user) {
    const locale = await getLocale();
    redirect(`/${locale}/login`);
  }
  return session;
}

export async function requireApprovedUser() {
  const session = await requireAuth();
  if (session.user.accountStatus !== "ACTIVE") {
    const locale = await getLocale();
    redirect(`/${locale}/login`);
  }
  return session;
}

export type AppRole = "admin" | "moderator" | "student" | "support";

const ROLE_HOME: Record<AppRole, string> = {
  admin: "admin/dashboard",
  moderator: "moderator/dashboard",
  student: "student/dashboard",
  support: "support/dashboard",
};

/**
 * Page-level role guard. Every staff and student page must call this (or a
 * permission check) itself: layouts do not re-render on client navigation, so
 * a layout-only check can be skipped.
 *
 * Unauthenticated (and, by default, non-ACTIVE) users are redirected to login.
 * Users whose role is not in `allowed` are redirected to their own dashboard
 * before any page data is loaded.
 */
export async function requireRole(
  allowed: readonly AppRole[],
  options: { requireActive?: boolean } = {}
) {
  // requireActive: false is only for pages that explain a pending or
  // suspended account to its owner (e.g. the student dashboard).
  const session =
    options.requireActive === false ? await requireAuth() : await requireApprovedUser();
  const role = session.user.role as AppRole;
  if (!allowed.includes(role)) {
    const locale = await getLocale();
    redirect(`/${locale}/${ROLE_HOME[role] ?? "login"}`);
  }
  return session;
}
