# syntax=docker/dockerfile:1
FROM node:20-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.1.0 --activate
WORKDIR /app

FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
COPY apps/worker/package.json apps/worker/
RUN pnpm install --frozen-lockfile --filter @railgrid/worker...

FROM deps AS build
COPY packages/shared packages/shared
COPY packages/db packages/db
COPY apps/worker apps/worker
RUN pnpm --filter @railgrid/db db:generate
RUN pnpm --filter @railgrid/worker build

FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S railgrid && adduser -S railgrid -G railgrid

COPY --from=build --chown=railgrid:railgrid /app/node_modules ./node_modules
COPY --from=build --chown=railgrid:railgrid /app/packages/shared ./packages/shared
COPY --from=build --chown=railgrid:railgrid /app/packages/db ./packages/db
COPY --from=build --chown=railgrid:railgrid /app/apps/worker/package.json ./apps/worker/package.json
COPY --from=build --chown=railgrid:railgrid /app/apps/worker/node_modules ./apps/worker/node_modules
COPY --from=build --chown=railgrid:railgrid /app/apps/worker/dist ./apps/worker/dist

USER railgrid
CMD ["node", "apps/worker/dist/index.js"]
