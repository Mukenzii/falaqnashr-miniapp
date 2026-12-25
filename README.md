# Falaq Nashr Mini App

The Falaq Nashr mobile app running inside Telegram as a Mini App, with the
backend it talks to.

| Folder | What it is |
|---|---|
| `app/` | The Flutter mobile app. `flutter build web` produces the Mini App; the phone builds are unchanged. |
| `backend/` | NestJS API (users, catalogue, content, payments) with Telegram sign-in and the bot's phone registration. |
| `frontend/` | An earlier React prototype of the Mini App. Not used any more. |
| `docker/`, `compose.yaml`, `Dockerfile` | Run the Mini App in a container on a developer machine. |
| `deploy/server/` | Container setup and one-time install script for a server. |

## Settings

No real settings are stored here. Copy `backend/.env.example` to
`backend/.env` (and `frontend/.env.example` to `frontend/.env` if you use the
prototype) and fill in the values on the machine that runs the code.

## Run the Mini App locally

```sh
./docker-local.sh up -d --build
```

Opens at http://127.0.0.1:5179/miniapp/ and forwards API calls to the staging
backend by default (`FALAQ_API_ORIGIN` changes that).

## Publish to a server

```sh
MINIAPP_SERVER=user@host ./deploy-server.sh
```

copies a fresh build next to `deploy/server/compose.yaml` on the server. The
first time, run `deploy/server/install.sh <domain>` there as root: it starts
the container, adds the web server site and requests a certificate.

## Backend

```sh
cd backend
cp .env.example .env   # then fill it in
npm ci
npm run migration:run
npm run build && npm run start:prod
```

The Mini App bot needs `TELEGRAM_MINIAPP_BOT_TOKEN`, `TELEGRAM_MINIAPP_URL`
and `TELEGRAM_BOT_WEBHOOK_SECRET`; see the comments in `.env.example`.
