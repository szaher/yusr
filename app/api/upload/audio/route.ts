import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/server/auth/config";
import { getStorage } from "@/server/lib/storage";
import { rateLimit } from "@/server/lib/rate-limit";
import { detectAudioType } from "@/server/lib/audio-file";
import { randomBytes } from "crypto";

const MAX_SIZE = 50 * 1024 * 1024;
// Only staff record voice notes (session grading, memorization reviews).
const UPLOAD_ROLES = ["moderator", "admin"];
const PER_MINUTE = 10;
const PER_DAY = 200;

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.accountStatus !== "ACTIVE" || !UPLOAD_ROLES.includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const userId = session.user.id;
  const minute = rateLimit(`upload-audio:min:${userId}`, PER_MINUTE, 60_000);
  const day = minute.success
    ? rateLimit(`upload-audio:day:${userId}`, PER_DAY, 24 * 3600_000)
    : minute;
  if (!day.success) {
    return NextResponse.json(
      { error: "Too many uploads" },
      { status: 429, headers: { "Retry-After": String(day.retryAfter ?? 60) } }
    );
  }

  const formData = await request.formData();
  const file = formData.get("file") as File | null;
  if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 });
  if (file.size > MAX_SIZE) return NextResponse.json({ error: "File too large" }, { status: 400 });

  const buffer = Buffer.from(await file.arrayBuffer());
  const detected = detectAudioType(buffer);
  if (!detected) {
    return NextResponse.json({ error: "Invalid file type" }, { status: 400 });
  }

  const random = randomBytes(8).toString("hex");
  const key = `audio/${userId}/${Date.now()}-${random}${detected.ext}`;
  const url = await getStorage().upload(key, buffer, detected.mime);

  return NextResponse.json({ url });
}
