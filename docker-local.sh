#!/bin/sh
# Runs this project's containers on this Mac. Arguments go to docker compose:
#   ./docker-local.sh up -d --build     start (Mini App at http://127.0.0.1:5179/miniapp/)
#   ./docker-local.sh ps | logs | down
# FALAQ_REBUILD_APP=1 recompiles the Mini App first.
set -eu
cd "$(dirname "$0")"
. ./docker-engine.sh
if [ ! -f app/build/web-local/index.html ] || [ "${FALAQ_REBUILD_APP:-0}" = "1" ]; then
    # The app calls the address it is served from; nginx forwards to the API.
    (cd app && flutter build web --release --no-wasm-dry-run \
        --dart-define=API_BASE_URL=origin \
        --dart-define=API_STAGING="${FALAQ_API_STAGING:-true}" \
        --base-href /miniapp/ --output build/web-local)
fi
if [ "$#" -eq 0 ]; then set -- ps; fi
exec docker compose "$@"
