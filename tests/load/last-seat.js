import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

const created = new Counter('booking_created');
const seatConflict = new Counter('booking_seat_conflict');
const limited = new Counter('booking_rate_limited');
const rejected = new Counter('booking_other_rejected');

export const options = {
  scenarios: {
    last_seat_burst: {
      executor: 'per-vu-iterations',
      vus: Number(__ENV.VUS || 1000),
      iterations: 1,
      maxDuration: '3m',
    },
  },
  thresholds: {
    booking_created: ['count==1'],
  },
};

export default function () {
  const payload = JSON.stringify({
    runId: __ENV.RUN_ID,
    fromIdx: Number(__ENV.FROM_IDX || 0),
    toIdx: Number(__ENV.TO_IDX || 1),
    classCode: __ENV.CLASS_CODE || 'SL',
    passengers: [{ name: `Load ${__VU}`, age: 30, gender: 'OTHER' }],
  });
  const response = http.post(`${__ENV.API_URL}/v1/bookings`, payload, {
    headers: {
      Authorization: `Bearer ${__ENV.ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': `00000000-0000-4000-8000-${String(__VU).padStart(12, '0')}`,
    },
  });

  if (response.status === 201) created.add(1);
  else if (response.status === 409 && /SEAT_TAKEN|INSUFFICIENT_SEATS/.test(response.body || '')) seatConflict.add(1);
  else if (response.status === 429) limited.add(1);
  else rejected.add(1);

  check(response, {
    'booking returned an expected contention response': (r) =>
      r.status === 201 || r.status === 409 || r.status === 429,
  });
}
