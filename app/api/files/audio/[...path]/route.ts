import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { auth } from "@/server/auth/config";
import { canAccessAudio } from "@/server/services/audio-access";
import { AUDIO_MIME_BY_EXT, isInsideDir } from "@/server/lib/audio-file";

// Recitation voice notes may belong to minors: never publicly cacheable.
const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(_request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const session = await auth();
  if (!session?.user?.id || session.user.accountStatus !== "ACTIVE") {
    return new NextResponse("Unauthorized", { status: 401, headers: PRIVATE_HEADERS });
  }

  const { path: segments } = await context.params;
  const baseDir = path.resolve(process.env.UPLOAD_DIR || "./uploads", "audio");
  const filePath = path.resolve(baseDir, ...segments);
  if (!isInsideDir(baseDir, filePath)) {
    return new NextResponse("Forbidden", { status: 403, headers: PRIVATE_HEADERS });
  }

  // Keys are audio/<uploaderUserId>/<file>; the stored URL is the lookup key.
  const relative = path.relative(baseDir, filePath).split(path.sep);
  const uploaderUserId = relative[0];
  const url = `/api/files/audio/${relative.join("/")}`;
  const allowed = await canAccessAudio(
    { id: session.user.id, role: session.user.role },
    url,
    uploaderUserId
  );
  if (!allowed) {
    return new NextResponse("Forbidden", { status: 403, headers: PRIVATE_HEADERS });
  }

  try {
    const data = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    return new NextResponse(data, {
      headers: {
        ...PRIVATE_HEADERS,
        "Content-Type": AUDIO_MIME_BY_EXT[ext] || "application/octet-stream",
      },
    });
  } catch {
    return new NextResponse("Not Found", { status: 404, headers: PRIVATE_HEADERS });
  }
}
