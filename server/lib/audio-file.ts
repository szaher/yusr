import path from "path";

export type AudioType = { mime: string; ext: string };

/**
 * Detects the audio container from its leading bytes. The declared MIME type
 * and filename come from the client and are not trusted.
 */
export function detectAudioType(buf: Uint8Array): AudioType | null {
  const ascii = (start: number, end: number) =>
    String.fromCharCode(...buf.subarray(start, end));

  if (buf.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WAVE") {
    return { mime: "audio/wav", ext: ".wav" };
  }
  if (buf.length >= 4 && ascii(0, 4) === "OggS") {
    return { mime: "audio/ogg", ext: ".ogg" };
  }
  if (
    buf.length >= 4 &&
    buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3
  ) {
    return { mime: "audio/webm", ext: ".webm" };
  }
  if (buf.length >= 12 && ascii(4, 8) === "ftyp") {
    return { mime: "audio/mp4", ext: ".m4a" };
  }
  if (buf.length >= 3 && ascii(0, 3) === "ID3") {
    return { mime: "audio/mpeg", ext: ".mp3" };
  }
  if (buf.length >= 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) {
    return { mime: "audio/mpeg", ext: ".mp3" };
  }
  return null;
}

/** True when `target` resolves strictly inside `baseDir` (no sibling-prefix match). */
export function isInsideDir(baseDir: string, target: string): boolean {
  const base = path.resolve(baseDir);
  const resolved = path.resolve(target);
  return resolved.startsWith(base + path.sep);
}

export const AUDIO_MIME_BY_EXT: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".webm": "audio/webm",
};
