#!/usr/bin/env bash
# One-time setup of the Telegram Mini App on this server. Needs root:
#   sudo bash /home/ubuntu/deploy/miniapp/install.sh <domain>
# It starts the Mini App container, adds an nginx site for <domain> the same
# way the other sites here were added, and requests a certificate. Safe to run
# again. It does not touch the other sites.
set -euo pipefail

D=/home/ubuntu/deploy/miniapp
DOMAIN="${1:-}"
PORT=5179
say() { printf '%s\n' "$*"; }

[ "$(id -u)" = 0 ] || { say "Run with sudo."; exit 1; }
[[ "$DOMAIN" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$ ]] || { say "Usage: install.sh <domain>, for example app.example.uz"; exit 1; }
[ -f "$D/web/index.html" ] && [ -f "$D/compose.yaml" ] || { say "The Mini App files are missing in $D."; exit 1; }
for other in /etc/nginx/sites-enabled/*; do
  [ "$(basename "$other")" = "$DOMAIN" ] && continue
  if grep -qE "server_name[^;]*[[:space:]]$DOMAIN[[:space:];]" "$other"; then say "$DOMAIN is already used by the site $(basename "$other"). Nothing changed."; exit 1; fi
done

# 1. Container.
chmod -R a+rX "$D/web" "$D/nginx.conf.template"
docker compose -f "$D/compose.yaml" up -d
ok=0
for _ in $(seq 1 30); do
  if curl -fs -m 5 -o /dev/null "http://127.0.0.1:$PORT/miniapp/version.json"; then ok=1; break; fi
  sleep 2
done
[ "$ok" = 1 ] || { say "The container did not answer on port $PORT."; docker compose -f "$D/compose.yaml" logs --tail 20; exit 1; }
say "container: running"

# 2. nginx site (same layout as the other sites on this server).
install -d -m 700 /etc/nginx/certs
mkdir -p /var/www/acme/.well-known/acme-challenge
if [ ! -e "/etc/nginx/certs/$DOMAIN.crt" ]; then
  openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=$DOMAIN" \
    -addext "subjectAltName=DNS:$DOMAIN" \
    -keyout "/etc/nginx/certs/$DOMAIN.key" -out "/etc/nginx/certs/$DOMAIN.crt" >/dev/null 2>&1
fi
SITE="/etc/nginx/sites-available/$DOMAIN"
[ -e "$SITE" ] && cp -p "$SITE" "$SITE.bak-$(date +%Y%m%d-%H%M%S)"
cat > "$SITE" <<NGX
server {
  listen 80; listen [::]:80; server_name $DOMAIN; server_tokens off;
  location /.well-known/acme-challenge/ { root /var/www/acme; }
  location / { return 301 https://$DOMAIN\$request_uri; }
}
server {
  listen 443 ssl http2; listen [::]:443 ssl http2; server_name $DOMAIN; server_tokens off;
  ssl_certificate /etc/nginx/certs/$DOMAIN.crt; ssl_certificate_key /etc/nginx/certs/$DOMAIN.key;
  ssl_protocols TLSv1.2 TLSv1.3;
  client_max_body_size 200m; access_log off;
  location /.well-known/acme-challenge/ { root /var/www/acme; }
  location / {
    proxy_pass http://127.0.0.1:$PORT; proxy_http_version 1.1;
    proxy_set_header Host $DOMAIN;
    proxy_set_header X-Real-IP \$remote_addr;
    proxy_set_header X-Forwarded-For \$remote_addr;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header X-Forwarded-Host ""; proxy_set_header Forwarded "";
    proxy_buffering off; proxy_request_buffering off;
    proxy_read_timeout 300s; proxy_send_timeout 300s;
  }
}
NGX
ln -sf "$SITE" "/etc/nginx/sites-enabled/$DOMAIN"
if ! nginx -t >/dev/null 2>&1; then
  nginx -t 2>&1 | tail -3
  rm -f "/etc/nginx/sites-enabled/$DOMAIN"
  say "web server config was refused; the new site was removed again and nothing else changed."
  exit 1
fi
systemctl reload nginx
say "web server: site $DOMAIN added"

# 3. Certificate, only once the domain really reaches this server.
t=$(openssl rand -hex 16)
echo "$t" > /var/www/acme/.well-known/acme-challenge/selftest
if [ "$(curl -skL -m 20 "http://$DOMAIN/.well-known/acme-challenge/selftest" || true)" != "$t" ]; then
  say "$DOMAIN does not reach this server yet (DNS record missing or still spreading)."
  say "Everything else is in place. Run this script again once the record works."
  exit 2
fi
if certbot certonly --webroot -w /var/www/acme -d "$DOMAIN" --non-interactive --agree-tos \
     --register-unsafely-without-email --keep-until-expiring \
     --deploy-hook 'systemctl reload nginx' >/dev/null 2>&1; then
  ln -sf "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" "/etc/nginx/certs/$DOMAIN.crt"
  ln -sf "/etc/letsencrypt/live/$DOMAIN/privkey.pem" "/etc/nginx/certs/$DOMAIN.key"
  nginx -t >/dev/null 2>&1 && systemctl reload nginx
  say "certificate: installed"
else
  say "certificate: FAILED (see /var/log/letsencrypt/letsencrypt.log); the site keeps its temporary certificate."
  exit 3
fi

code=$(curl -s -m 20 -o /dev/null -w '%{http_code}' "https://$DOMAIN/miniapp/version.json" || true)
say "check: https://$DOMAIN/miniapp/ answers $code"
[ "$code" = 200 ] && echo "$DOMAIN" > "$D/installed.domain"
