import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

const rateLimited = new Counter('auth_rate_limited');

export const options = {
  scenarios: {
    login_burst: { executor: 'constant-arrival-rate', rate: 30, timeUnit: '1s', duration: '30s', preAllocatedVUs: 20, maxVUs: 100 },
  },
};

export default function () {
  const response = http.post(`${__ENV.API_URL}/v1/auth/login`, JSON.stringify({ email: __ENV.TEST_EMAIL, password: `invalid-${__ITER}-${__VU}` }), {
    headers: { 'Content-Type': 'application/json' },
  });
  if (response.status === 429) rateLimited.add(1);
  check(response, { 'login rejects invalid credentials or limits the request': (r) => r.status === 401 || r.status === 429 });
}
