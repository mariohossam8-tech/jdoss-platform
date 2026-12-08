#!/bin/sh
# Container entry point. ROLE=all (default) | web | worker
set -e
ROLE="${ROLE:-all}"
PORT="${PORT:-3000}"
if [ "$ROLE" = "worker" ]; then exec npm run worker; fi
npx prisma migrate deploy
if [ "$SEED_ON_START" = "1" ]; then npm run seed || echo "seed failed, continuing"; fi
if [ "$ROLE" = "all" ]; then
  # keep the worker alive alongside the web server
  ( while true; do npm run worker || true; echo "worker exited, restarting in 5s"; sleep 5; done ) &
fi
exec npx next start -p "$PORT"
