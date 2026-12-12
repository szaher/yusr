import { describe, it, expect } from "vitest";
import path from "path";
import { detectAudioType, isInsideDir } from "../audio-file";

// Regression tests for F-04 (content not checked; prefix path check).
const bytes = (...parts: (string | number[])[]) =>
  Uint8Array.from(
    parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p))
  );

describe("detectAudioType", () => {
  it("recognises the supported containers by magic bytes", () => {
    expect(detectAudioType(bytes("RIFF", [0, 0, 0, 0], "WAVE"))?.ext).toBe(".wav");
    expect(detectAudioType(bytes("OggS", [0, 2]))?.ext).toBe(".ogg");
    expect(detectAudioType(bytes([0x1a, 0x45, 0xdf, 0xa3, 0x01]))?.ext).toBe(".webm");
    expect(detectAudioType(bytes([0, 0, 0, 0x20], "ftypM4A ", [0]))?.ext).toBe(".m4a");
    expect(detectAudioType(bytes("ID3", [4, 0]))?.ext).toBe(".mp3");
    expect(detectAudioType(bytes([0xff, 0xfb, 0x90]))?.ext).toBe(".mp3");
  });

  it("rejects non-audio content even if named .mp3", () => {
    expect(detectAudioType(bytes("<html><script>"))).toBeNull();
    expect(detectAudioType(bytes("%PDF-1.7"))).toBeNull();
    expect(detectAudioType(new Uint8Array())).toBeNull();
  });
});

describe("isInsideDir", () => {
  const base = path.resolve("/srv/uploads/audio");

  it("accepts files under the directory", () => {
    expect(isInsideDir(base, path.join(base, "user1", "a.webm"))).toBe(true);
  });

  it("rejects traversal, the directory itself and sibling prefixes", () => {
    expect(isInsideDir(base, path.resolve(base, "..", "secret.txt"))).toBe(false);
    expect(isInsideDir(base, base)).toBe(false);
    expect(isInsideDir(base, path.resolve("/srv/uploads/audio-private/x.webm"))).toBe(false);
  });
});
