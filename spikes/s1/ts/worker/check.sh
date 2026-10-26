#!/bin/sh
# Runs the sim under workerd (Cloudflare's runtime) through wrangler dev, fetches all 50 seeds
# from it, and compares the result with the Kotlin fixture. The first run downloads wrangler.
set -eu
cd "$(dirname "$0")"
PORT=18787
npx --yes wrangler@4 dev --port $PORT --local > wrangler.log 2>&1 &
WRANGLER=$!
trap 'kill $WRANGLER 2>/dev/null || true' EXIT
for i in $(seq 1 60); do
  if curl -sf "http://127.0.0.1:$PORT/" -o workerd.json; then break; fi
  sleep 2
done
node ../scripts/compare-fixture.ts workerd.json ../../fixture/kotlin.json
