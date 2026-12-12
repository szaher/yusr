import { describe, it, expect, afterEach } from "vitest";
import {
  rateLimit,
  clientIpFromHeaders,
  loginAttemptsPerMinute,
} from "../rate-limit";

// Regression tests for F-17 (login throttling bypass and spoofable client IP).
describe("clientIpFromHeaders", () => {
  afterEach(() => {
    delete process.env.TRUSTED_PROXY_HOPS;
  });

  it("ignores a client-supplied left-most X-Forwarded-For entry", () => {
    const h = new Headers({ "x-forwarded-for": "1.2.3.4, 203.0.113.9" });
    expect(clientIpFromHeaders(h)).toBe("203.0.113.9");
  });

  it("honours TRUSTED_PROXY_HOPS for chained proxies", () => {
    process.env.TRUSTED_PROXY_HOPS = "2";
    const h = new Headers({
      "x-forwarded-for": "spoofed, 198.51.100.7, 10.0.0.2",
    });
    expect(clientIpFromHeaders(h)).toBe("198.51.100.7");
  });

  it("falls back to X-Real-IP, then unknown", () => {
    expect(clientIpFromHeaders(new Headers({ "x-real-ip": "192.0.2.1" }))).toBe("192.0.2.1");
    expect(clientIpFromHeaders(new Headers())).toBe("unknown");
  });
});

describe("rateLimit", () => {
  it("rejects the 6th attempt within the window", () => {
    const key = `test:${Math.random()}`;
    for (let i = 0; i < 5; i++) {
      expect(rateLimit(key, 5, 60_000).success).toBe(true);
    }
    const blocked = rateLimit(key, 5, 60_000);
    expect(blocked.success).toBe(false);
    expect(blocked.retryAfter).toBeGreaterThan(0);
  });
});

describe("loginAttemptsPerMinute", () => {
  afterEach(() => {
    delete process.env.LOGIN_RATE_LIMIT_PER_MINUTE;
  });

  it("defaults to 5 and ignores invalid values", () => {
    expect(loginAttemptsPerMinute()).toBe(5);
    process.env.LOGIN_RATE_LIMIT_PER_MINUTE = "abc";
    expect(loginAttemptsPerMinute()).toBe(5);
    process.env.LOGIN_RATE_LIMIT_PER_MINUTE = "0";
    expect(loginAttemptsPerMinute()).toBe(5);
  });

  it("accepts a positive override (used by E2E)", () => {
    process.env.LOGIN_RATE_LIMIT_PER_MINUTE = "1000";
    expect(loginAttemptsPerMinute()).toBe(1000);
  });
});
