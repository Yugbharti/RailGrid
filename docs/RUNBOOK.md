# RailGrid Operations Runbook

## First response

1. Check `GET /health`, `GET /ready`, and `/metrics`; `/health` only indicates process liveness while readiness also checks dependencies.
2. Correlate API JSON logs with `requestId`. Do not copy access tokens, refresh tokens, or payment secrets into incident notes.
3. Before retrying a payment or refund manually, inspect its database state and gateway identifiers. The payment reconciler and idempotency keys are the recovery path.

## Stuck payments or webhook outage

- Inspect `payments` in `CREATED` or `REFUND_PENDING`, `payment_events`, and worker logs.
- Restore webhook delivery and keep the reconciler online. It queries unresolved gateway orders; never mark a payment captured based only on browser state.
- For captured payments whose hold expired, use the existing late-payment path: seat reacquisition or `REFUND_DUE`.
- Escalate unresolved items older than 15 minutes with payment/order IDs redacted in shared channels.

## Redis loss

- Auth rate limiting switches to a stricter in-process fallback; waiting-room and realtime features can be degraded.
- Recover Redis and workers. PostgreSQL remains the seat allocation authority; inspect active allocations and do not repair inventory from Redis state.

## Database failover

- Check `/ready`, Prisma connection errors, and migration status. Keep API traffic gated until the runtime database is writable and the exclusion constraint exists.
- After recovery, run `tests/load/verify-no-overlaps.sql` and inspect failed BullMQ jobs before replaying them.

## Provider outage

- Train live status should use cached/last-known-good data and expose stale status. Check `railgrid_train_data_*` metrics, quota configuration, and provider credentials.
- Do not disable schema validation or quota protection to force live requests.

## Deployment rollback

- Roll back application images first when the schema remains backward compatible. For destructive schema changes, restore from the documented database backup procedure; never run ad hoc reverse SQL during an incident.

## Load and chaos exercises

- Use an isolated seeded environment, never production inventory. The k6 scripts require `API_URL`; last-seat additionally needs `RUN_ID`, a valid `ACCESS_TOKEN`, and one available seat. See `tests/chaos/README.md` for recovery checks.
- The current global API limit is 120 requests per IP per minute. A 1,000 VU single-source test will mostly measure rate limiting unless traffic is distributed across trusted source IPs; do not call that a database concurrency proof.
