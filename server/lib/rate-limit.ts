import { headers } from "next/headers";

const store = new Map<string, number[]>();

let cleanupScheduled = false;
function scheduleCleanup() {
  if (cleanupScheduled) return;
  cleanupScheduled = true;
  setTimeout(() => {
    const now = Date.now();
    for (const [key, timestamps] of store) {
      const filtered = timestamps.filter((t) => now - t < 3600_000);
      if (filtered.length === 0) {
        store.delete(key);
      } else {
        store.set(key, filtered);
      }
    }
    cleanupScheduled = false;
  }, 60_000);
}

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number
): { success: boolean; retryAfter?: number } {
  const now = Date.now();
  const timestamps = store.get(key) || [];
  const windowStart = now - windowMs;

  const recent = timestamps.filter((t) => t > windowStart);

  if (recent.length >= limit) {
    const oldestInWindow = recent[0];
    const retryAfter = Math.ceil((oldestInWindow + windowMs - now) / 1000);
    return { success: false, retryAfter };
  }

  recent.push(now);
  store.set(key, recent);
  scheduleCleanup();

  return { success: true };
}

/**
 * Client IP as seen by the trusted reverse proxy.
 *
 * The left-most X-Forwarded-For entry is supplied by the client and can be
 * forged to dodge per-IP limits. Proxies append the address they saw, so the
 * entry TRUSTED_PROXY_HOPS from the right (default 1: the installer's nginx)
 * is the first one an attacker cannot choose. X-Real-IP (set by nginx to
 * $remote_addr) is used when there is no X-Forwarded-For.
 */
export function clientIpFromHeaders(headersList: Headers): string {
  const hops = Math.max(1, Number(process.env.TRUSTED_PROXY_HOPS) || 1);
  const forwarded = headersList
    .get("x-forwarded-for")
    ?.split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (forwarded && forwarded.length > 0) {
    return forwarded[Math.max(0, forwarded.length - hops)];
  }
  return headersList.get("x-real-ip")?.trim() || "unknown";
}

export async function getClientIp(): Promise<string> {
  return clientIpFromHeaders(await headers());
}

/** Login attempts allowed per client IP per minute (default 5). */
export function loginAttemptsPerMinute(): number {
  const configured = Number(process.env.LOGIN_RATE_LIMIT_PER_MINUTE);
  return Number.isInteger(configured) && configured > 0 ? configured : 5;
}
