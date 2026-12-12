import { Permissions } from "@/server/permissions";
import { authorizeExport } from "@/server/lib/export-auth";
import { getTopPerformers } from "@/server/services/progress";
import { generateCsv } from "@/server/lib/csv";

export async function GET() {
  const denied = await authorizeExport(Permissions.REPORTS_VIEW);
  if (denied) return denied;

  const performers = await getTopPerformers(100);

  const headers = [
    "Student Name",
    "Group",
    "Quran %",
    "Milestones",
    "Current Streak (weeks)",
  ];
  const rows = performers.map((p) => [
    p.studentName,
    p.groupName || "",
    String(p.quranPercentage ?? 0),
    String(p.milestoneCount ?? 0),
    String(p.currentStreak ?? 0),
  ]);

  const csv = generateCsv(headers, rows);
  const date = new Date().toISOString().split("T")[0];

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="student-progress-${date}.csv"`,
    },
  });
}
