# syntax=docker/dockerfile:1
FROM node:20-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.1.0 --activate
WORKDIR /app

FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter @railgrid/api...

FROM deps AS build
COPY packages/shared packages/shared
COPY packages/db packages/db
COPY apps/api apps/api
RUN pnpm --filter @railgrid/db db:generate
RUN pnpm --filter @railgrid/api build

FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S railgrid && adduser -S railgrid -G railgrid

COPY --from=build --chown=railgrid:railgrid /app/node_modules ./node_modules
COPY --from=build --chown=railgrid:railgrid /app/packages/shared ./packages/shared
COPY --from=build --chown=railgrid:railgrid /app/packages/db ./packages/db
COPY --from=build --chown=railgrid:railgrid /app/apps/api/package.json ./apps/api/package.json
COPY --from=build --chown=railgrid:railgrid /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build --chown=railgrid:railgrid /app/apps/api/dist ./apps/api/dist

USER railgrid
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:4000/health || exit 1

CMD ["node", "apps/api/dist/index.js"]
