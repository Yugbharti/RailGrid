# Chaos recovery exercises

Run only against an isolated environment with disposable payment credentials and data. Capture database state and worker/API logs before and after each exercise.

| Exercise | Fault injection | Recovery evidence |
| --- | --- | --- |
| API exits during checkout | Stop API after order creation and before browser verify; deliver the captured gateway webhook after restart | One confirmed booking or an explicit refund due; no duplicate payment event effect |
| Redis unavailable | Stop cache Redis while API and PostgreSQL remain up; try auth, waiting room, booking and health routes | Auth uses documented fallback; DB allocation remains authoritative; `/ready` reports dependency loss |
| Delayed/duplicate webhook | Delay then replay the same signed event ID | `payment_events.gateway_event_id` deduplicates; booking/payment reach one terminal-consistent state |
| Worker stopped | Stop worker while creating an outbox event/payment, then restart it | Outbox is published and reconciliation converges; no lost or duplicated side effect |

For each run, record start/end timestamps, commit SHA, fault, expected state, observed state, and SQL evidence. These are procedures only; no chaos run is claimed by this document.
