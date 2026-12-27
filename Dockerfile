# syntax=docker/dockerfile:1.7
# ---------- Build stage ----------
FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV CI=true
RUN npm install -g pnpm@11.28.5
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src
COPY public ./public
COPY shared ./shared
RUN pnpm run build

# ---------- Runtime stage ----------
FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8787 \
    DATA_FILE=/data/store.json \
    COOKIE_SECURE=1 \
    TRUST_PROXY=1 \
    BACKUP_INTERVAL_HOURS=24 \
    BACKUP_KEEP=14
RUN npm install -g pnpm@11.28.5
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --prod --frozen-lockfile
COPY --from=build /app/dist ./dist
COPY --from=build /app/server ./server
COPY --from=build /app/shared ./shared
COPY scripts/backup.mjs scripts/restore.mjs ./scripts/
RUN mkdir -p /data && chown -R node:node /app /data
USER node
EXPOSE 8787
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8787/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server/index.mjs"]
