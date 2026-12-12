#!/bin/sh
# Applies versioned Prisma migrations without ever dropping data.
#
# - Fresh database: `prisma migrate deploy` creates the schema.
# - Database created by the old `prisma db push` entrypoint (application tables
#   exist, no _prisma_migrations table): the live schema must match
#   prisma/schema.prisma exactly. Only then is the 0_init baseline recorded as
#   applied. Any drift stops the start-up without touching the database.
set -e

BASELINE="0_init"

state=$(node -e "
const { Client } = require('pg');
const c = new Client({ connectionString: process.env.DATABASE_URL });
c.connect()
  .then(() => c.query(\"select to_regclass('public._prisma_migrations') is not null as m, to_regclass('public.\\\"User\\\"') is not null as u\"))
  .then(r => { const { m, u } = r.rows[0]; console.log(m ? 'migrated' : (u ? 'legacy' : 'empty')); return c.end(); })
  .catch(e => { console.error(e.message); process.exit(1); });
")

if [ "$state" = "legacy" ]; then
  echo "Existing schema without migration history detected; checking for drift..."
  set +e
  npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code > /tmp/yusr-schema-drift.txt 2>&1
  drift=$?
  set -e
  if [ "$drift" -eq 0 ]; then
    echo "Schema matches; recording baseline migration $BASELINE as applied."
    npx prisma migrate resolve --applied "$BASELINE"
  else
    echo "ERROR: the database schema differs from this release's schema." >&2
    cat /tmp/yusr-schema-drift.txt >&2
    echo "No changes were made. Back up the database, then follow 'Upgrading from a db push install' in docs/technical/deployment.md." >&2
    exit 1
  fi
fi

npx prisma migrate deploy
