#!/usr/bin/env bash
# SSH tunnel to PostgreSQL on the server: localhost:5433 -> server:5432.
# The database only listens on the server's localhost, so it cannot be
# reached directly.
#
# Setup: set  SSH_TUNNEL_HOST=root@<SERVER_IP>  in `.env`.
# Run:   npm run db:tunnel   (keep the window open; stop with Ctrl+C)
set -euo pipefail
cd "$(dirname "$0")/.."

HOST="$(grep -E '^SSH_TUNNEL_HOST=' .env | head -1 | cut -d= -f2- || true)"
if [ -z "${HOST}" ]; then
  echo "SSH_TUNNEL_HOST is empty in .env. Example: SSH_TUNNEL_HOST=root@1.2.3.4" >&2
  exit 1
fi

LOCAL_PORT="$(grep -E '^DB_PORT=' .env | head -1 | cut -d= -f2-)"
echo "Tunnel: localhost:${LOCAL_PORT:-5433} -> ${HOST}:5432 (Ctrl+C to stop)"
exec ssh -N -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 \
  -L "127.0.0.1:${LOCAL_PORT:-5433}:127.0.0.1:5432" "${HOST}"
