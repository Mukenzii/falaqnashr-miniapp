# Two images from one file:
#   web - the Mini App (the mobile app built for the web) behind nginx
#   api - the NestJS backend
#
# The Mini App is compiled by Flutter on the Mac (see docker-local.sh) and only
# copied in here: a Flutter toolchain inside the image would add several GB.

# ---- backend ---------------------------------------------------------------
FROM node:22-bookworm-slim AS api-build
WORKDIR /build
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --no-audit --no-fund && npm cache clean --force
COPY backend/nest-cli.json backend/tsconfig.json backend/tsconfig.build.json ./
COPY backend/src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim AS api
WORKDIR /app
RUN groupadd --gid 10001 falaq \
    && useradd --uid 10001 --gid falaq --no-create-home --shell /usr/sbin/nologin falaq
COPY --from=api-build /build/node_modules ./node_modules
COPY --from=api-build /build/dist ./dist
COPY backend/package.json ./
USER falaq
EXPOSE 3000
HEALTHCHECK --interval=20s --timeout=5s --start-period=30s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/v1/settings').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "dist/main"]

# ---- Mini App --------------------------------------------------------------
FROM nginxinc/nginx-unprivileged:1.29-alpine AS web
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY app/build/web-local/ /usr/share/nginx/html/miniapp/
EXPOSE 8080
HEALTHCHECK --interval=20s --timeout=5s --start-period=5s --retries=3 \
    CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/miniapp/version.json"]
