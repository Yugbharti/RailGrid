import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  scenarios: {
    mixed_browse: {
      executor: 'ramping-vus',
      startVUs: 5,
      stages: [
        { duration: '15s', target: 25 },
        { duration: '30s', target: 25 },
        { duration: '15s', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
  },
};

export default function () {
  const baseUrl = __ENV.API_URL || 'http://localhost:4000';

  const healthRes = http.get(`${baseUrl}/health`);
  check(healthRes, {
    'health is 200': (r) => r.status === 200,
  });

  const liveRes = http.get(`${baseUrl}/v1/trains/12919/live`);
  check(liveRes, {
    'live status is 200 or 429': (r) => r.status === 200 || r.status === 429,
  });

  sleep(1);
}
