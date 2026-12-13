# Multi-stage build: stage 1 compiles TypeScript, stage 2 ships only what runs.
# Build context is the repo root (npm workspaces share one lockfile).

FROM node:22-alpine AS build
WORKDIR /app
# Copy manifests first so `npm ci` is cached until dependencies change.
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY web/package.json web/
COPY packages/shared/package.json packages/shared/
RUN npm ci -w api --include-workspace-root=false
COPY packages/shared packages/shared
COPY api api
RUN npm run build -w api

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY web/package.json web/
COPY packages/shared/package.json packages/shared/
RUN npm ci -w api --include-workspace-root=false --omit=dev && npm cache clean --force
COPY --from=build /app/api/dist api/dist
# Don't run as root inside the container.
USER node
EXPOSE 4000
CMD ["node", "api/dist/index.js"]
