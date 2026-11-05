# Один образ: NestJS отдаёт API (/api/*) и собранный Angular из ./public.
FROM node:24.15-alpine AS web
WORKDIR /web
COPY web/package*.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN NODE_OPTIONS=--max-old-space-size=2048 npm run build

FROM node:24.15-alpine AS server-build
WORKDIR /srv
COPY server/package*.json ./
RUN npm ci --no-audit --no-fund
COPY server/ ./
RUN npm run build

FROM node:24.15-alpine AS server-deps
WORKDIR /srv
COPY server/package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM node:24.15-alpine
WORKDIR /app
ENV NODE_ENV=production
ARG REVISION=dev
ENV REVISION=$REVISION
COPY --from=server-deps /srv/node_modules ./node_modules
COPY --from=server-build /srv/dist ./dist
COPY server/package.json ./package.json
COPY --from=web /web/dist/web/browser ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:3000/api/health/deep || exit 1
CMD ["node", "dist/main.js"]
