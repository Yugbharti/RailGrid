-- Run after the load burst with psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v run_id= -f tests/load/verify-no-overlaps.sql
-- Optional RUN_ID narrows the report: psql ... -v run_id=123 -f ...
SELECT COUNT(*) AS overlapping_active_allocation_pairs
FROM seat_allocations a
JOIN seat_allocations b
  ON a.run_id = b.run_id
 AND a.seat_id = b.seat_id
 AND a.id < b.id
 AND a.status IN ('HELD', 'CONFIRMED')
 AND b.status IN ('HELD', 'CONFIRMED')
 AND int4range(a.from_idx, a.to_idx) && int4range(b.from_idx, b.to_idx)
WHERE (:'run_id' = '' OR a.run_id = :'run_id'::bigint);
