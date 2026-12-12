# Remediation plan: academy-production-readiness audit

Source: `evidence/audit-report.md` and `evidence/audit-release.json` (audit of `6654c67`, decision **NO-GO**).
Branch: `remediation/production-readiness` (local only; nothing is pushed or deployed).

## 1. Baseline (before any change, same commit, this checkout)

| Gate | Command | Result | Evidence |
|---|---|---|---|
| Typecheck | `tsc --noEmit` | exit 2, 12 errors (all in `server/permissions/__tests__/check.test.ts`) | `evidence/baseline/tsc.log` |
| Lint | `eslint .` (`pnpm lint` = `next lint`, which no longer exists in Next 16) | exit 1, 28 errors, 23 warnings | `evidence/baseline/eslint.log` |
| Unit | `vitest run` | exit 1, 4/4 tests fail; 22 files collected, including 21 Playwright specs | `evidence/baseline/vitest.log` |
| Build | `next build --webpack` | exit 0 (middleware deprecation warning) | `evidence/baseline/build.log` |
| E2E | `playwright test` (audit run, throwaway DB) | 38 passed, 13 failed, 6 skipped, 1 flaky | `evidence/audit-report.md` |
| Assessment probe | `exam-verify.ts` (audit) | T1–T5 all reproduce | `evidence/audit-exam-verify.log` |
| Access probe | `bola-probe.sh` (audit) | learner reads admin pages; anonymous audio 200 | `evidence/audit-bola-probe.log` |

All local test databases are disposable `postgres:16-alpine` containers on a free loopback port. The E2E config currently hard-codes `localhost:5432`, and its global setup runs `prisma db push --force-reset`. On a developer machine that port can belong to an unrelated database, so the E2E harness has to be fixed (F-09) before E2E is run from this checkout.

## 2. Validation of findings

All 18 findings were re-checked against the current code. Details are in `findings.json`.

| ID | P | Validation | Notes |
|---|---|---|---|
| F-01 | P0 | CONFIRMED: `docker-entrypoint.sh` runs `db push --accept-data-loss`; there is no `prisma/migrations/` directory | Root cause shared with F-15: the entrypoint couples schema sync and seeding to every start |
| F-15 | P0 | CONFIRMED: `seedAdminUser` (admin123456) and `seedDemoData` (demo123456) run unconditionally | Same root cause as F-01 |
| F-03 | P0 | CONFIRMED: 36 staff pages only call `requireApprovedUser()`; the dashboard layout only checks that a session exists | Root cause: no role guard primitive; layouts can't be relied on (Next docs, *Layouts and auth checks*) |
| F-02 | P0 | CONFIRMED: `gradeSubmission` calls `examAnswer.update` for questions with no answer row | |
| F-04 | P1 | CONFIRMED (code + audit probe) | |
| F-05 | P1 | CONFIRMED: `saveAnswers` creates attempt N+1 without checking `maxAttempts` | |
| F-06 | P1 | CONFIRMED: the denominator is `template.totalPoints` | **Changes computed results. Needs academic approval (see §5).** |
| F-07 | P2 | CONFIRMED (T5) | |
| F-08 | P2 | CONFIRMED (T4) | |
| F-09 | P1 | CONFIRMED (baseline above) | Includes CI `next lint` |
| F-10 | P1 | CONFIRMED: advisories verified against GHSA during the audit | |
| F-11 | P2 | CONFIRMED: export routes use keys from `server/permissions/constants.ts` that are never seeded | Duplicate source of truth with `lib/constants/permissions.ts` |
| F-12 | P1 | CONFIRMED: there is no mail transport | Mail provider choice needed (§5) |
| F-13 | P1 | CONFIRMED (config). EACCES suspected | |
| F-14 | P1 | CONFIRMED (code). Legal parts need human input | |
| F-16 | P2 | CONFIRMED (code) | |
| F-17 | P2 | CONFIRMED (audit probe) | |
| F-18 | P3 | CONFIRMED: four independent small items | BOM removal touches the Quran dataset. It is an encoding artefact, not text, but it is recorded for the curriculum reviewer |

**False positives:** none found.
**Duplicates and shared causes:**
- F-01 and F-15 share one root cause: the entrypoint.
- F-11 and the permission unit tests (F-09) both come from the duplicated permission constants.
- F-13 depends on F-01, because a restart re-runs the push.
- F-17 is the suspected cause of the E2E login timeouts in F-09.

## 3. Dependencies between fixes

```
F-09 test harness (safe E2E DB, vitest scope)  ──► every regression test below
F-01/F-15 deploy safety ──► F-13 durable uploads ──► production rollout of any fix
F-03 role guard ──► F-04 audio access (reuses the ownership helper)
F-02/F-05/F-06/F-07/F-08 exam service (one file, shared scoring helper)
F-10 upgrade ──► full E2E re-run
```

## 4. Change sets (each one is an independently reviewable local commit)

| # | Change set | Findings | Human approval needed |
|---|---|---|---|
| 1 | Test harness: vitest unit scope, fixed permission tests, overridable and guarded E2E DB, `lint` → `eslint .`, CI updated | F-09 (part) | No |
| 2 | Deployment safety: baseline migration `0_init`, entrypoint runs `migrate deploy` (auto-baseline only when the live schema has zero drift), no seed on start, admin bootstrap from env, demo data opt-in, docs and installer | F-01, F-15 | Existing installs must change the admin password and review demo accounts (runbook; nothing is deleted automatically) |
| 3 | Access control: `requireRole` per page, object-level group ownership on moderator detail pages, student assignment ownership | F-03 | The role matrix keeps today's intent: admin pages→admin; moderator pages→moderator+admin; support pages→support+admin. Product owner to confirm |
| 4 | Audio privacy: auth plus ownership on download, `private, no-store`, ACTIVE-only upload, rate limit, magic bytes, path check | F-04 | No |
| 5 | Assessment correctness: upsert on grade, server-side attempt limit, score bounds, served-question denominator, timer start on view plus server-side expiry | F-02, F-05, F-06, F-07, F-08 | **F-06 denominator and the answer-reveal timing are grading policy. Implemented as the obvious intent, flagged for academic approval** |
| 6 | Dependency upgrade: next 16.5.x, eslint-config-next, next-auth beta.32, pinned pnpm in Docker | F-10 | No (minor/patch upgrades) |
| 7 | Hardening: export permission keys and CSV formula neutralisation, revoked sessions end, rate limit inside `authorize`, notification ownership, BOM, security headers, middleware→proxy | F-11, F-16, F-17, F-18 | No |
| 8 | Operations: uploads volume and ownership, backups include uploads, pinned image tag, restore runbook | F-13 | Backup encryption key management and RPO/RTO targets |
| 9 | Privacy (technical part): service worker never caches authenticated routes, caches cleared on logout | F-14 (part) | Privacy notice, terms, guardian consent, retention and deletion policy are **BLOCKED** on legal/product input |
| 10 | Password reset: tokens hashed at rest, admin-issued reset link as a working recovery path | F-12 (part) | Mail provider selection is **BLOCKED** |
| 11 | Remaining lint errors (no rule disabled) | F-09 (rest) | No |

Order: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11, by priority, with the test harness first so that every fix lands with a regression test.

## 5. Decisions reserved for humans

1. **Grading policy (academic lead):**
   - F-06: the percentage is computed over the questions actually served to the student.
   - F-05: correct answers are revealed only after the student can make no further attempts.
   - F-08: scores outside `0..points` are rejected.

   Historical `totalScore` and `passed` values are **not** recomputed. Re-grading past pooled exams is a separate, human-approved operation.
2. **Role matrix (product/security owner):** confirm the page-to-role mapping in change set 3.
3. **Existing deployments (operator):**
   - Rotate `admin@yusr.academy`.
   - Decide whether to deactivate the demo accounts on existing installs. A read-only report script is provided; nothing is deleted.
4. **Mail provider** for password reset (F-12).
5. **Privacy/legal** (F-14): privacy notice, terms, guardian consent for minors, retention, account deletion and export.
6. **Backups** (F-13): encryption key custody, RPO/RTO, restore drill sign-off.
7. **Curriculum:** a qualified reviewer signs off on the pinned Quran text and translation edition and licence. This was never in scope for code changes.
8. **Release approval:** remains with a human after an independent verification pass.

## 6. Migration and recovery plan (schema)

- `prisma/migrations/0_init/migration.sql` is generated from the current `schema.prisma` with `prisma migrate diff --from-empty`. It changes no tables in existing databases.
- New installs: `prisma migrate deploy` creates the schema.
- Existing installs (schema created by `db push`):
  1. The entrypoint sees that `_prisma_migrations` is missing while application tables exist.
  2. It runs `prisma migrate diff --from-config-datasource --to-migrations` and requires an empty diff.
  3. Only then does it run `prisma migrate resolve --applied 0_init`.

  On any drift it **stops without changing anything** and prints the recovery steps from `docs/technical/deployment.md`.
- Rollback: the previous image re-runs `db push` (not recommended). Rolling back to this image is non-destructive: `migrate deploy` with already-applied migrations is a no-op. Before upgrading, take a `pg_dump` (installer `backup.sh`).
- No step uses `--accept-data-loss`, `--force-reset` or `migrate reset` against non-test databases.
