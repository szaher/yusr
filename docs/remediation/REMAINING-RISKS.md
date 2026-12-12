# Remaining risks

Risks that remain after the remediation, ordered by priority. None is hidden by a suppressed check: lint, typecheck and every test run with all rules enabled.

| ID | Priority | Risk | Why it remains | Mitigation / next step |
|---|---|---|---|---|
| R-01 | P2 | `pnpm audit --prod` still reports 4 high advisories: browserslist and zod exact-pinned by `@serwist/next`, effect exact-pinned by `@prisma/config`. | They need new upstream releases. Overriding exact pins could break the service worker or Prisma CLI. | They sit on build/CLI paths, not request handling. Re-check on each upstream release (B-11). |
| R-02 | P2 | Rate limits (login, forgot password, upload) are kept in process memory. | No shared store (e.g. Redis) is deployed. | Fine for the single-container installer topology. With more than one replica, move the limiter to a shared store. |
| R-03 | P2 | A suspended or banned user keeps access for up to 60 s. | The JWT re-checks the database at most every 60 s, a trade-off against a database query on every request. | Lower `SESSION_RECHECK_MS` if policy requires it. |
| R-04 | P2 | Self-service password reset sends no email. | No mail provider (B-04). | Admin-issued one-time links. |
| R-05 | P1 | Privacy notice, terms, guardian consent, retention and deletion do not exist. | Legal input needed (B-05). | Must be resolved before onboarding minors in most jurisdictions. |
| R-06 | P2 | Backups are not encrypted and the restore has not been rehearsed. | Operator decisions (B-06). | Runbook added. Rehearse it and record the measured RTO. |
| R-07 | P2 | Per-IP throttling can be bypassed when the app is reachable without the reverse proxy (client-supplied X-Forwarded-For). | That deployment is a misconfiguration; the installer binds 127.0.0.1 behind nginx. | Documented in deployment.md. The per-account lockout still applies. |
| R-08 | P3 | No full Content-Security-Policy; only `frame-ancestors 'none'` and the other baseline headers. | A full CSP needs nonce plumbing for Next.js inline scripts plus the KSU Quran iframe; that is a feature-sized change. | Next hardening step. |
| R-09 | P2 | Past pooled-exam results keep the old denominator. | Changing recorded results needs academic approval (B-02). | Identify affected submissions with a read-only query once approved. |
| R-10 | P3 | `messages/ar.json` and `messages/en.json` contain duplicate JSON keys (the last one wins). | Already present; deduplicating would be an unrelated refactor. | Clean up in a separate change, checking which value is intended. |
| R-11 | P2 | CI has not been observed running. Nothing was pushed. | Push and deploy are outside the brief. | The first push to a PR should run lint, tsc, unit, integration and E2E. Treat a red run as a blocker. |
| R-12 | P2 | Existing installs keep the published default accounts until an operator acts. | Deleting or changing user accounts automatically is a destructive operation. | B-08 and the read-only report script. |
| R-13 | P3 | The Docker image used in the container verification was built before the F-12, F-14 and lint commits. | Rebuild time. | Those commits are covered by tsc, unit, integration, build and E2E. Verification should rebuild the image from the final commit. |
| R-14 | P1 | Curriculum gate UNKNOWN: no qualified reviewer sign-off (CUR-01). | Needs a human expert (B-07). | — |
