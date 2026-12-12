#!/bin/sh
set -e

echo "Waiting for database..."
until node -e "
const net = require('net');
const s = new net.Socket();
s.connect(5432, process.env.DB_HOST || 'db', () => { s.destroy(); process.exit(0); });
s.on('error', () => { process.exit(1); });
" 2>/dev/null; do
  sleep 1
done
echo "Database is ready."

echo "Applying migrations..."
./scripts/db-migrate.sh

# Idempotent reference data (roles, permissions, settings, Quran data). It never
# creates accounts with known passwords: the first admin comes from
# ADMIN_EMAIL / ADMIN_PASSWORD, and only while no admin exists.
echo "Seeding reference data..."
npx prisma db seed

echo "Starting app..."
exec node server.js
