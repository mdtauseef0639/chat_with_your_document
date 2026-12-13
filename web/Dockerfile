# Multi-stage build using Next.js "standalone" output (small runtime image).
# Build context is the repo root (npm workspaces share one lockfile).

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY web/package.json web/
COPY packages/shared/package.json packages/shared/
RUN npm ci -w web --include-workspace-root=false
COPY packages/shared packages/shared
COPY web web
# Rewrites in next.config.ts are fixed at build time, so the API address is a build arg.
ARG API_INTERNAL_URL=http://api:4000
ENV API_INTERNAL_URL=$API_INTERNAL_URL
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build -w web

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
COPY --from=build /app/web/.next/standalone ./
COPY --from=build /app/web/.next/static web/.next/static
COPY --from=build /app/web/public web/public
USER node
EXPOSE 3000
CMD ["node", "web/server.js"]
