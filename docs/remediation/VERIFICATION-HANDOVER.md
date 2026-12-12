# Independent verification handover

Use this to check the remediation independently. Please do not take the author's evidence on trust: re-run it. Use only synthetic data and disposable databases (names must end in `_test`). Never connect these steps to production.

## 0. Setup
```bash
git checkout remediation/production-readiness
git log --oneline main..HEAD        # 18 commits: change sets, test fixes and docs (see CHANGELOG.md)
pnpm install --frozen-lockfile
docker run -d --rm --name verify-pg -e POSTGRES_USER=v -e POSTGRES_PASSWORD=v -p 127.0.0.1:55999:5432 postgres:16-alpine
```

## 1. Gates (expected: all pass)
```bash
pnpm lint && npx tsc --noEmit && pnpm test:run
docker exec verify-pg createdb -U v integ_test
export DATABASE_URL=postgresql://v:v@127.0.0.1:55999/integ_test INTEGRATION_DATABASE_URL=$DATABASE_URL
npx prisma migrate deploy && npx prisma db seed && pnpm test:integration
docker exec verify-pg createdb -U v yusr_test
E2E_DATABASE_URL=postgresql://v:v@127.0.0.1:55999/yusr_test AUTH_SECRET=verify npx playwright test --retries=0
DATABASE_URL=postgresql://x:x@127.0.0.1:1/x AUTH_SECRET=x pnpm build
pnpm audit --prod                   # expect 0 critical; 4 high listed in REMAINING-RISKS R-01
```

## 2. Targeted checks per finding

| ID | How to check | Expected |
|---|---|---|
| F-01 | Restore a copy of a db-push-era database into a `_test` database, then run `DATABASE_URL=… ./scripts/db-migrate.sh`. Repeat after adding a column by hand. | Without drift: baselined, data intact. With drift: exit 1, nothing changed. |
| F-15 | Build the image from the final commit and start it with `ADMIN_EMAIL`/`ADMIN_PASSWORD` against an empty DB. Try admin@yusr.academy / admin123456 and student@yusr.academy / demo123456. Restart with different ADMIN_* values. | Only the env-supplied admin exists. Published passwords fail. No second admin is created. |
| F-03 | Sign in as each role and open every other role's dashboard URL directly (not via the sidebar). As moderator A, open moderator B's student detail, review and grade URLs. | Redirected to own dashboard; no data from other groups. |
| F-04 | Fetch an audio URL anonymously, as an unrelated student, and as the referenced student. Upload a renamed text file as `.webm`. Try uploading as a student. | 401 / 403 / 200 with `Cache-Control: private, no-store`. Fake audio rejected. Student upload refused. |
| F-02/05–08 | Create a 2-of-4 pooled exam with a recitation question and `maxAttempts=1`. Submit; try a second submit; grade with an out-of-range score, then valid scores; let an attempt expire. | Grading succeeds; second submit refused; percentage over served questions; out-of-range score rejected; expired attempt finalised. **Check against the rules an academic lead approves (B-01).** |
| F-10 | `pnpm why next next-auth prisma` | 16.5.1 / 5.0.0-beta.32 / 7.10.1 |
| F-11 | As admin, export users and reports. Include a student named `=1+1`. | Downloads work; the cell starts with `'`. |
| F-12 | Admin → Users → "Reset link"; open it in a private window; reuse it. Check the `PasswordResetToken.token` column. | Works once. Stored value is a 64-hex hash, not the link token. Audit log entry exists. |
| F-13 | Run the generated `install.sh` on a throwaway VM; upload audio; `docker compose up -d --force-recreate`; run `backup.sh`; follow the restore runbook on a second VM. | Audio survives; the archive holds db, uploads and env; the restore works. Record the RTO. |
| F-14 | Sign in, browse the dashboard, then inspect DevTools → Application → Cache Storage; log out and inspect again. | No dashboard HTML/RSC, `/api/` or audio entries; runtime caches emptied at logout. |
| F-16 | Sign in as a student in browser A. Ban them as admin in browser B. Wait 60 s and navigate in A. | Session ends. |
| F-17 | Send 6 bad passwords to `/api/auth/callback/credentials` from one IP through the proxy. | 6th → `code=rate_limited`. |
| F-18 | `curl -I` any page; mark another user's notification read via the action. | Headers present, no `x-powered-by`; update count 0. |
| N-01 | Open admin levels, classes and groups in ar and en. | Edit, Save and Delete labels translated. |

## 3. Things the author could not check
- CI on GitHub (nothing was pushed).
- The installer end-to-end on a real VM, and a restore drill.
- Browser checks of the service-worker behaviour (F-14) and the admin reset-link UI (F-12) beyond build/type checks.
- The container check (`evidence/F-13/container-test.md`) used an image built from the working tree before the F-12 commit; it included the F-13 changes. Rebuild from the final commit.

## 4. Recording results
For each ID, set the status in `findings.json` to VERIFIED (or reopen it) with your name or role, the date and an evidence reference. Human decisions in `BLOCKERS.md` are recorded by their owners.
