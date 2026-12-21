#!/bin/sh
# Start Worqtra on Render. Migrations are safe to repeat.
# Demo seed runs only when SEED_DEMO=true, and the seed itself skips a database that already has users.
set -eu

npx prisma migrate deploy

if [ "${SEED_DEMO:-}" = "true" ]; then
  npm run db:seed
fi

exec npm start
