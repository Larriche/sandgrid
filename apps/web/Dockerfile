FROM node:22-alpine
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/web/package.json ./apps/web/

RUN npm ci -w @sandgrid/web

EXPOSE 5173
CMD ["npx", "vite", "--host", "--port", "5173"]
