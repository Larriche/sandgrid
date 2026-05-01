FROM node:22-alpine
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/web/package.json ./apps/web/

RUN npm ci -w @sandgrid/web \
    && addgroup -S sandgrid && adduser -S sandgrid -G sandgrid \
    && chown -R sandgrid:sandgrid /app

USER sandgrid

EXPOSE 5173
CMD ["npm", "run", "dev", "-w", "@sandgrid/web", "--", "--host", "0.0.0.0", "--port", "5173"]
