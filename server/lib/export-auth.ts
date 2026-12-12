import { auth } from "@/server/auth/config";
import { hasPermission } from "@/server/permissions";

/**
 * Authorises a CSV export: an ACTIVE account holding `permission`.
 * Returns an error Response, or null when allowed.
 */
export async function authorizeExport(permission: string): Promise<Response | null> {
  const session = await auth();
  if (!session?.user?.id) return new Response("Unauthorized", { status: 401 });
  if (session.user.accountStatus !== "ACTIVE") {
    return new Response("Forbidden", { status: 403 });
  }
  if (!(await hasPermission(session.user.id, permission))) {
    return new Response("Forbidden", { status: 403 });
  }
  return null;
}
