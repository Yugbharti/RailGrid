# RailGrid Deployment Guide

This guide covers **Tier A** (low-cost, production-realistic deployment) as specified in `agent.md` § 17.2.

---

## 1. Architecture Overview (Tier A)

| Component | Target Host | Notes |
| --- | --- | --- |
| **Web (`apps/web`)** | Vercel | Next.js 14 App Router (`app.<domain>`) |
| **API (`apps/api`)** | Fly.io / Render | Docker (`apps/api/Dockerfile`), `>=2` instances, Mumbai (`bom`) region (`api.<domain>`) |
| **Worker (`apps/worker`)** | Fly.io / Render | Docker (`apps/worker/Dockerfile`), single or replicated BullMQ pool |
| **PostgreSQL 16** | Neon | Pooled runtime `DATABASE_URL` + direct `DATABASE_MIGRATION_URL`, TLS required |
| **Redis (Cache/PubSub)** | Upstash / Redis Cloud | `allkeys-lru` eviction policy (`REDIS_URL`) |
| **Redis (BullMQ Queue)** | Upstash / Redis Cloud | Separate instance/DB with `noeviction` policy (`QUEUE_REDIS_URL`) |
| **Edge / WAF** | Cloudflare | Proxied DNS, Full (Strict) TLS, `/v1/auth/*` rate rules, Turnstile |
| **Email & Monitoring** | Resend + Grafana Cloud | Transactional emails + Prometheus `/metrics` scraping |

---

## 2. Database Setup (Neon PostgreSQL 16)

1. Create a Neon project in the nearest region (e.g., `aws-ap-south-1` / Mumbai).
2. Verify `btree_gist` extension support (required by `20261103000100_seat_allocation_exclusion`).
3. Copy **two** connection strings:
   - **Pooled connection string** (hostname contains `-pooler`, with `?sslmode=require`) → set as `DATABASE_URL` in API and Worker runtime secrets.
   - **Direct unpooled connection string** (with `?sslmode=require`) → set as `DATABASE_MIGRATION_URL` **only** in CI/migration runner secrets. Never expose `DATABASE_MIGRATION_URL` to runtime containers.
4. Run migrations from CI or a trusted admin shell:
   ```bash
   pnpm --filter @railgrid/db db:migrate
   ```
5. Optionally verify the GiST exclusion constraint:
   ```bash
   psql "$DATABASE_MIGRATION_URL" -f packages/db/prisma/verify-segment-constraint.sql
   ```

---

## 3. Redis Setup (Dual Instance)

- **Cache / PubSub / Rate Limiter (`REDIS_URL`)**: Configure `maxmemory-policy allkeys-lru`. Used for rate-limit sliding windows, RailRadar cache/locks, WebSocket pub/sub, and waiting room sorted sets.
- **BullMQ Queues (`QUEUE_REDIS_URL`)**: Configure `maxmemory-policy noeviction` so memory pressure never silently evicts queued `process-refund`, `send-email`, or `generate-ticket` jobs.

---

## 4. API & Worker Deployment (Fly.io / Render)

1. Build and push using `apps/api/Dockerfile` and `apps/worker/Dockerfile`.
2. Set all required environment variables from `.env.example` in the platform secret manager:
   - `NODE_ENV=production`
   - `DATABASE_URL` (Neon pooled URL)
   - `REDIS_URL`, `QUEUE_REDIS_URL`
   - `JWT_ACCESS_SECRET`, `REFRESH_TOKEN_PEPPER`, `OUTBOX_ENCRYPTION_KEY` (each `>= 32` random characters)
   - `ALLOWED_ORIGINS=https://app.<domain>`
   - `COOKIE_DOMAIN=<domain>`
   - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (test mode keys)
   - `RESEND_API_KEY`, `RESEND_FROM`
   - `TRAIN_DATA_PROVIDER=railradar` (or `fixture` if no key) and `RAILRADAR_API_KEY`
3. Configure health checks on the API service:
   - Liveness: `GET /health`
   - Readiness: `GET /ready`

---

## 5. Web Deployment (Vercel)

1. Connect the GitHub repository to Vercel with Root Directory set to `apps/web` (or monorepo install `pnpm install` + build `pnpm --filter @railgrid/web build`).
2. Set environment variables:
   - `NEXT_PUBLIC_API_URL=https://api.<domain>`
   - `NEXT_PUBLIC_APP_URL=https://app.<domain>`

---

## 6. Razorpay Webhook & Cloudflare Edge

1. In the **Razorpay Test Dashboard → Webhooks**, add:
   - URL: `https://api.<domain>/v1/webhooks/razorpay`
   - Events: `payment.captured`, `payment.failed`
   - Secret: match `RAZORPAY_WEBHOOK_SECRET`
2. In **Cloudflare**:
   - Proxy `app.<domain>` and `api.<domain>` with SSL/TLS mode set to **Full (Strict)**.
   - Enable Cloudflare WAF managed rules and add a rate-limiting rule on `/v1/auth/*`.
   - Configure Turnstile site/secret keys (`TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`).

---

## 7. Post-Deploy Verification

1. Check `GET https://api.<domain>/health` (`200 ok`) and `GET https://api.<domain>/ready` (`200 ready` with `database: ok`, `redis: ok`).
2. Check `GET https://api.<domain>/metrics` returns Prometheus exposition text.
3. Run a test booking + Razorpay test checkout end-to-end and confirm PNR generation.
4. Run `k6` mixed-traffic smoke test (`tests/load/mixed-traffic.js`) against staging before opening traffic.
