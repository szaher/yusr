import createNextIntlPlugin from "next-intl/plugin";
import withSerwistInit from "@serwist/next";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const withSerwist = withSerwistInit({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV === "development",
});

// Baseline hardening headers (F-18). A full Content-Security-Policy needs
// nonces for the inline theme script and is tracked in REMAINING-RISKS.md.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Microphone stays available to the app itself for voice notes.
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
  // Only honoured over HTTPS; no includeSubDomains so other hosts on the
  // operator's domain are unaffected.
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];

const nextConfig = {
  output: "standalone" as const,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default withSerwist(withNextIntl(nextConfig));
