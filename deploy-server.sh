#!/bin/sh
# Builds the Mini App and copies it, with its container setup, to the server.
# Publishing a new version afterwards is this same command: the container
# serves the copied folder directly. The one-time setup on the server
# (container, web server site, certificate) is deploy/server/install.sh.
set -eu
cd "$(dirname "$0")"
HOST="${MINIAPP_SERVER:?set MINIAPP_SERVER, e.g. ubuntu@server}"
DIR=/home/ubuntu/deploy/miniapp
(cd app && flutter build web --release --no-wasm-dry-run \
    --dart-define=API_BASE_URL=origin \
    --base-href /miniapp/ --output build/web-server)
ssh -o BatchMode=yes "$HOST" "mkdir -p $DIR/web"
rsync -az --delete -e "ssh -o BatchMode=yes" app/build/web-server/ "$HOST:$DIR/web/"
rsync -az -e "ssh -o BatchMode=yes" deploy/server/compose.yaml deploy/server/install.sh docker/nginx.conf.template "$HOST:$DIR/"
ssh -o BatchMode=yes "$HOST" "chmod -R a+rX $DIR/web $DIR/nginx.conf.template && chmod 755 $DIR && du -sh $DIR/web | cut -f1"
echo "copied to $HOST:$DIR"
