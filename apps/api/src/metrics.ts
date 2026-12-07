/** Process-local metrics. Labels are deliberately bounded to avoid cardinality growth. */
const counters = new Map<string, number>();
const httpBuckets = [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5];
const httpCounts = new Map<number, number>(httpBuckets.map((bucket) => [bucket, 0]));
let httpCount = 0;
let httpSum = 0;

export function incrementMetric(name: string, label = ''): void {
  const key = `${name}\u0000${label}`;
  counters.set(key, (counters.get(key) ?? 0) + 1);
}

export function observeHttpRequest(seconds: number): void {
  httpCount += 1;
  httpSum += seconds;
  for (const bucket of httpBuckets) if (seconds <= bucket) httpCounts.set(bucket, httpCounts.get(bucket)! + 1);
}

function escapeLabel(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n');
}

export function renderApplicationMetrics(): string {
  const lines = [
    '# HELP railgrid_http_requests_total Completed HTTP requests',
    '# TYPE railgrid_http_requests_total counter',
  ];
  const httpCounterLabels = [...counters.entries()].filter(([key]) => key.startsWith('http_requests_total\u0000'));
  for (const [key, value] of httpCounterLabels) {
    const [, label] = key.split('\u0000');
    lines.push(`railgrid_http_requests_total{${label}} ${value}`);
  }
  lines.push(
    '# HELP railgrid_http_request_duration_seconds HTTP request latency',
    '# TYPE railgrid_http_request_duration_seconds histogram',
  );
  for (const bucket of httpBuckets) lines.push(`railgrid_http_request_duration_seconds_bucket{le="${bucket}"} ${httpCounts.get(bucket)}`);
  lines.push(`railgrid_http_request_duration_seconds_bucket{le="+Inf"} ${httpCount}`);
  lines.push(`railgrid_http_request_duration_seconds_sum ${httpSum}`);
  lines.push(`railgrid_http_request_duration_seconds_count ${httpCount}`);
  for (const metric of ['railgrid_booking_attempts_total', 'railgrid_double_booking_prevented_total']) {
    lines.push(`# HELP ${metric} ${metric === 'railgrid_booking_attempts_total' ? 'Booking attempts by result' : 'Booking conflicts prevented by database constraints'}`);
    lines.push(`# TYPE ${metric} counter`);
    for (const [key, value] of counters.entries()) {
      const [name, label] = key.split('\u0000');
      if (name === metric) lines.push(`${metric}{${label}} ${value}`);
    }
  }
  return lines.join('\n');
}

export function metricLabel(value: string): string {
  return escapeLabel(value);
}
