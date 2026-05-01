# ---- Build ----
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/

RUN npm ci -w @sandgrid/api

COPY apps/api ./apps/api/

RUN npm run build -w @sandgrid/api

# ---- Runtime ----
FROM node:22-alpine
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/

RUN npm ci -w @sandgrid/api --omit=dev

COPY --from=builder /app/apps/api/dist ./apps/api/dist

RUN mkdir -p /data \
    && addgroup -S sandgrid && adduser -S sandgrid -G sandgrid \
    && chown -R sandgrid:sandgrid /app /data

USER sandgrid

ENV PORT=3025
ENV SANDGRID_DB_PATH=/data/sandgrid.db

EXPOSE 3025
CMD ["node", "apps/api/dist/server.js"]
