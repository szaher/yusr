# Regression tests

Every test runs on synthetic fixtures only. Integration and E2E tests refuse any database whose name does not end in `_test`.

## How to run

```bash
pnpm lint                       # eslint, all rules enabled
npx tsc --noEmit
pnpm test:run                   # unit (vitest.config.ts)

# integration: disposable migrated + seeded database
export DATABASE_URL=postgresql://USER:PASS@HOST:PORT/yusr_integ_test
INTEGRATION_DATABASE_URL=$DATABASE_URL npx prisma migrate deploy
INTEGRATION_DATABASE_URL=$DATABASE_URL npx prisma db seed
INTEGRATION_DATABASE_URL=$DATABASE_URL pnpm test:integration

# E2E: the global setup resets and seeds the disposable database itself
E2E_DATABASE_URL=postgresql://USER:PASS@HOST:PORT/yusr_test AUTH_SECRET=local-e2e npx playwright test
```

CI (`.github/workflows/ci.yml`) runs the same jobs. It has not been observed running (R-11).

## Tests added or repaired, by finding

| Finding | Test | Type | Failed before the fix? |
|---|---|---|---|
| F-01 | migration script against fresh, legacy (db push) and drifted databases | scripted, `evidence/F-01-F-15/validation.md` | n/a: new behaviour; drift case shows no change |
| F-01 | CI integration job applies `prisma migrate deploy` from empty | CI | — |
| F-15 | seed cases S1–S7 (no env, weak password, published password in production, demo refused in production, idempotent) | scripted, `evidence/F-01-F-15/validation.md` | yes (S1 created admin123456 before) |
| F-15 | container: no published password authenticates; re-create keeps a single admin | scripted, `evidence/F-13/container-test.md` | — |
| F-03 | `e2e/security/staff-pages.spec.ts` (11): student blocked from 8 staff routes; moderator2 cannot see another moderator's student on attendance/memorization; own student visible | E2E | yes: 9/11 failed on pre-fix pages (`evidence/F-03/e2e-before-fix.log`) |
| F-17 | `server/lib/__tests__/rate-limit.test.ts` (trusted hop selection, spoofed XFF, defaults) | unit | yes: 5 failed |
| F-17 | container: `/api/auth/callback/credentials` attempts 6–7 rate limited | scripted | — |
| F-04 | `server/lib/__tests__/audio-file.test.ts` (magic bytes, sibling-directory traversal) | unit | yes |
| F-04 | `tests/integration/audio-access.test.ts` (2): uploader/assigned student allowed, unrelated student and moderator denied | integration | yes |
| F-02 | `tests/integration/exam-grading.test.ts` › grading with recitation/unanswered questions | integration | yes (P2025) |
| F-05 | same file › maxAttempts=1 second submit refused; retake via createRetakeSubmission only | integration | yes |
| F-06 | same file › 2-of-4 pool scored over served questions; undrawn answers ignored | integration + unit (`exam-scoring.test.ts`) | yes (50% before, 100% after) |
| F-07 | same file › start on view; late save rejected and finalised; window-end finalisation | integration | yes (3/3) |
| F-08 | same file › out-of-range score rejected, attempt stays SUBMITTED | integration + unit | yes |
| F-11 | `server/lib/__tests__/csv.test.ts` (formula neutralisation) | unit | yes |
| F-16 | `server/auth/__tests__/jwt.test.ts` (5): mismatch, deleted user and missing id clear the session; recheck interval | unit | yes |
| F-12 | `tests/integration/password-reset.test.ts` (2): hash at rest, single use, expiry, replacement, lockout cleared | integration | n/a: new service |
| F-18 | `prisma/__tests__/quran-dataset.test.ts` (no BOM) | unit | yes |
| F-18 | `tests/integration/notification.test.ts` (cannot mark another user's notification) | integration | yes |
| F-09 | `server/permissions/__tests__/check.test.ts` (5) rewritten for the current query shape | unit | yes: 4/4 failed at baseline |
| N-01 | `lib/__tests__/messages.test.ts` (ar/en key parity; organization page keys) | unit | yes |
| F-09 | 9 existing E2E specs repaired (strict mode, unconfirmed dialogs, debounce, stale labels, data collision) | E2E | they were the failures |

## Final results (commit c652212)

| Gate | Result | Evidence |
|---|---|---|
| ESLint | 0 errors (baseline 28) | `evidence/final/lint.log` |
| TypeScript | exit 0 (baseline exit 2) | `evidence/final/tsc.log` |
| Unit | 38/38 (baseline 0/4 collected-and-run) | `evidence/final/unit.log` |
| Integration | 14/14 | `evidence/final/integration.log` |
| E2E | 69/69, retries=0 | `evidence/e2e/full-suite.md` |
| Production build | exit 0, no deprecation warnings | `evidence/final/build.log` |
| `pnpm audit --prod` | critical 0, high 4 (baseline 10 critical) | `evidence/final/audit.log` |
