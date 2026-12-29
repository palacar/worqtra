#!/bin/sh
# Start Worqtra on Render. Migrations are safe to repeat.
# Demo seed runs only when SEED_DEMO=true, and the seed itself skips a database that already has users.
# When SEED_DEMO is not true, production bootstrap can migrate the Master admin, remove .test demo data, and create the optional demo vendor.
set -eu

npx prisma migrate deploy

if [ "${SEED_DEMO:-}" = "true" ]; then
  npm run db:seed
else
  npx tsx scripts/production-bootstrap.ts
fi

exec npm start
