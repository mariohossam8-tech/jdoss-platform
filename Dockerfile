# JDOSS Events platform: one image, two roles (web app and background worker).
FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

FROM deps AS build
COPY . .
RUN npx prisma generate && npm run build

FROM base AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 STORAGE_DIR=/data/storage PORT=3000
COPY --from=build /app ./
RUN mkdir -p /data/storage
EXPOSE 3000
# ROLE=all (default: web app + worker in one container, sharing one media volume), ROLE=web or ROLE=worker
CMD ["sh", "/app/start.sh"]
