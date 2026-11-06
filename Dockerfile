FROM node:24-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY apps/autoparts/package*.json ./
RUN npm ci --no-audit --no-fund
COPY apps/autoparts/ ./
RUN npm run typecheck && npm run build

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000
ARG REVISION=unknown
ENV REVISION=$REVISION
COPY --from=build --chown=node:node /app ./
COPY --chown=node:node deploy/preview-health.mjs ./preview-health.mjs
USER node
EXPOSE 3000
CMD ["sh", "-c", "npm run db:setup && exec node node_modules/next/dist/bin/next start --hostname 0.0.0.0 --port 3000"]
