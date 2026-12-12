# Container verification (image built from this branch, throwaway postgres:16-alpine, synthetic data)

```
start1 healthy=0
Applying migrations...
1 migration found in prisma/migrations
Applying migration `0_init`
The following migration(s) have been applied:
migrations/
    └─ migration.sql
All migrations have been successfully applied.
Seeding reference data...
Starting seed...
Created the first administrator from ADMIN_EMAIL
Starting app...
--- whoami / uploads perms
nextjs
drwxr-xr-x    2 nextjs   nodejs        4096 Dec 12 15:33 /app/uploads
write-ok
--- default accounts
Checked 1 accounts: 0 accept a published password (0 active).
1
6236
0_init
--- login probes
admin@yusr.academy -> no session (302 http://0.0.0.0:3000/login?error=CredentialsSignin&code=credentials)
student@yusr.academy -> no session (302 http://0.0.0.0:3000/login?error=CredentialsSignin&code=credentials)
owner@example.test -> SESSION (302 http://0.0.0.0:3000/)
--- headers
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Content-Security-Policy: frame-ancestors 'none'
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), geolocation=(), microphone=(self)
Strict-Transport-Security: max-age=31536000
--- anonymous audio
401 cache=private, no-store
=== restart
No pending migrations to apply.
Admin account already exists; bootstrap skipped
synthetic
1
=== recreate (new container, same volumes, different ADMIN_* env)
No pending migrations to apply.
Admin account already exists; bootstrap skipped
synthetic
owner@example.test
--- callback endpoint throttling (default 5/min)
attempt 1: ?error=CredentialsSignin&code=credentials
attempt 2: ?error=CredentialsSignin&code=credentials
attempt 3: ?error=CredentialsSignin&code=credentials
attempt 4: ?error=CredentialsSignin&code=credentials
attempt 5: ?error=CredentialsSignin&code=credentials
attempt 6: ?error=CredentialsSignin&code=rate_limited
attempt 7: ?error=CredentialsSignin&code=rate_limited
--- spoofed X-Forwarded-For does not reset the limit
spoofed: ?error=CredentialsSignin&code=credentials
```

Note: the image was built before the F-12 and F-14 commits; those are covered by unit/integration tests and the build.
Note: the spoofed X-Forwarded-For probe hit the app directly (no reverse proxy), so the right-most entry was client-supplied. Behind the installer's nginx (proxy_add_x_forwarded_for) the right-most entry is the real client address; see REMAINING-RISKS.md R-07.
