# F-01 / F-15 validation (disposable postgres:16-alpine, synthetic rows only)

## Migration script `scripts/db-migrate.sh`
| Case | Setup | Result |
|---|---|---|
| Fresh | empty database | exit 0. `migrate deploy` applied `0_init`. `migrate diff --from-config-datasource --to-schema` → exit 0 (no drift) |
| Legacy | schema created by `prisma db push` (old entrypoint) + 1 synthetic user | exit 0. Drift check empty → `0_init` marked applied (`applied_steps_count=0`, no DDL run). User count 1 → 1. Rerun: "No pending migrations" |
| Drift | `db push` + extra column `legacy_note` holding data | exit 1. Prints "Removed column legacy_note". `_prisma_migrations` not created; the column and its value are intact |

## Seed / admin bootstrap
| Case | Env | Result |
|---|---|---|
| S1 | no ADMIN_* | exit 0. 0 users. Warning printed |
| S2 | production, 8-char password | exit 1 ("at least 12 characters"). 0 users |
| S3 | production, `admin123456` | exit 1 (rejected) |
| S4 | production, strong password | exit 0. One ACTIVE admin, email lower-cased |
| S5 | rerun with different ADMIN_* | exit 0. Still 1 user; existing admin untouched |
| S6 | production + SEED_DEMO_DATA=true | exit 1 (refused). No demo users |
| S7 | development + SEED_DEMO_DATA=basic | exit 0. 7 demo users added |

## `scripts/report-default-accounts.ts` (read-only)
On the S7 database it lists the 7 demo accounts that accept a published password, 6 of them active, and exits 1. It writes nothing.
