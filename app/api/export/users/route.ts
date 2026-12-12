import { Permissions } from "@/server/permissions";
import { authorizeExport } from "@/server/lib/export-auth";
import { getAllUsers } from "@/server/services/user";
import { generateCsv } from "@/server/lib/csv";

export async function GET() {
  const denied = await authorizeExport(Permissions.USERS_LIST);
  if (denied) return denied;

  // Page through every user instead of silently truncating at one page.
  const PAGE_SIZE = 1000;
  const users: Awaited<ReturnType<typeof getAllUsers>>["items"] = [];
  for (let page = 1; ; page++) {
    const { items } = await getAllUsers(page, PAGE_SIZE);
    users.push(...items);
    if (items.length < PAGE_SIZE) break;
  }

  const headers = ["Name", "Name (AR)", "Email", "Role", "Status", "Created At"];
  const rows = users.map((u) => [
    u.name,
    u.nameAr || "",
    u.email,
    u.role?.name || "",
    u.accountStatus || "ACTIVE",
    u.createdAt.toISOString().split("T")[0],
  ]);

  const csv = generateCsv(headers, rows);
  const date = new Date().toISOString().split("T")[0];

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="users-${date}.csv"`,
    },
  });
}
