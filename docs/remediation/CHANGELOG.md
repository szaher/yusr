# Remediation changelog

Branch `remediation/production-readiness`, based on `main` at the audited revision. One commit per change set. Each can be reviewed and reverted on its own unless noted.

## Security and access control
- **Role guard on every dashboard page** (F-03, `a52784e`). `requireRole()` runs before any data loads, and wrong-role users are redirected to their own dashboard. Moderator detail pages check group ownership. Student assignment detail is scoped to the signed-in student.
- **Login throttling covers every entry point** (F-17, `bbcd0a3`). It runs inside `authorize()`, so it also covers `/api/auth/callback/credentials`. The client IP comes from the trusted proxy hop (`TRUSTED_PROXY_HOPS`). Adds the missing `auth.rateLimited` message.
- **Revoked sessions end** (F-16, `6cd557e`). The JWT is cleared on a tokenVersion mismatch or a deleted user. Status is re-checked every 60 s. Suspending, banning or deactivating revokes sessions.
- **Password reset** (F-12, `0b3e1bf`). Tokens are hashed at rest and single use. A reset ends sessions and clears lockout. New admin-only `users.reset_password` permission issues one-time 24h links (audit-logged).
- **Exports** (F-11, `647514e`). Permission keys exist in the seeded list. Exports require an ACTIVE account. CSV cells are protected against formula injection. The users export pages through all users.
- **Baseline security headers**: X-Frame-Options, frame-ancestors, nosniff, Referrer-Policy, Permissions-Policy and HSTS; `x-powered-by` removed (F-18, `9d4227d`).
- Notification "mark read" is scoped to the recipient (F-18).

## Privacy
- **Recitation audio** (F-04, `da1a534`). Downloads require an ACTIVE session and an entitlement, and responses are `private, no-store`. Uploads are limited to moderators and admins, rate-limited and checked for audio magic bytes.
- **Service worker** (F-14, `51302d6`). Signed-in pages and `/api/*` are never cached offline. Logout clears runtime caches.

## Deployment and data safety
- **Versioned migrations** (F-01, `239d7b1`). Baseline migration `0_init`. Start-up runs `migrate deploy`. An existing db-push database is baselined only with zero drift; otherwise start-up stops without changing anything. `--accept-data-loss` removed.
- **No default credentials** (F-15, `239d7b1`, `aa96fb8`). The first admin comes from `ADMIN_EMAIL`/`ADMIN_PASSWORD`. Demo data is opt-in and refused in production. A read-only report lists accounts that still accept a published password.
- **Uploads, backups and versions** (F-13, `8a75977`). Persistent `uploads` volume writable by the non-root user. Pinned `YUSR_IMAGE_TAG`. `backup.sh` covers DB, uploads and config. Restore runbook.

## Assessment correctness (F-02, F-05–F-08, `242ab2f`)
- Exams with recitation or unanswered questions can be graded.
- `maxAttempts` is enforced. Answers are revealed only when no attempt remains.
- Percentage is over the questions actually served.
- The timer starts on first view. Expired attempts are finalised with their saved answers.
- Grades are validated against question points.
- **Historical results are not recomputed** (see BLOCKERS B-02).

## Dependencies and tooling
- next 16.5.1, eslint-config-next 16.5.1, next-auth 5.0.0-beta.32, Prisma 7.10.1, zod 4.6.7; shadcn CLI moved to devDependencies; pnpm pinned (F-10, `ed27a39`). Prod audit: critical 10 → 0.
- `middleware.ts` → `proxy.ts` (Next.js 16 convention) (F-18).
- Test harness (F-09, `5040a60`, `a55071e`):
  - unit and integration Vitest configs
  - guarded disposable E2E database
  - CI runs lint, tsc, unit, integration (with `migrate deploy`) and E2E
  - all 28 ESLint errors fixed without disabling rules

## Content
- Removed an invisible U+FEFF before ayah 1:1. Visible text unchanged. Guarded by a test (F-18).
- Added missing admin organization labels (ar/en) (N-01, `086b8f2`).

## Configuration added
| Variable | Default | Purpose |
|---|---|---|
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | unset | First administrator; used only while no admin exists |
| `SEED_DEMO_DATA` | unset | `basic`/`true` seed demo data (refused in production) |
| `ALLOW_DEMO_DATA_IN_PRODUCTION` | unset | Explicit override for demo data in production |
| `TRUSTED_PROXY_HOPS` | `1` | Reverse proxies in front of the app |
| `LOGIN_RATE_LIMIT_PER_MINUTE` | `5` | Login attempts per IP per minute |
| `UPLOAD_DIR` | `/app/uploads` (image) | Audio storage |
| `YUSR_IMAGE_TAG` | prompted | Installer image version |
