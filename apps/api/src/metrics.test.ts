import { describe, it, expect } from 'vitest';
import {
  incrementMetric,
  observeHttpRequest,
  renderApplicationMetrics,
  metricLabel,
} from './metrics.js';

describe('Phase 9: Prometheus Metrics', () => {
  it('escapes backslash, quotes, and newlines in metric labels', () => {
    expect(metricLabel('GET')).toBe('GET');
    expect(metricLabel('/v1/"test"\\path\nline')).toBe('/v1/\\"test\\"\\\\path\\nline');
  });

  it('increments bounded counters and renders Prometheus text exposition', () => {
    incrementMetric('http_requests_total', 'method="GET",route="/health",result="success"');
    incrementMetric('http_requests_total', 'method="GET",route="/health",result="success"');
    incrementMetric('railgrid_booking_attempts_total', 'result="created"');
    incrementMetric('railgrid_double_booking_prevented_total', 'reason="SEAT_TAKEN"');

    const output = renderApplicationMetrics();
    expect(output).toContain('# TYPE railgrid_http_requests_total counter');
    expect(output).toContain('railgrid_http_requests_total{method="GET",route="/health",result="success"} 2');
    expect(output).toContain('railgrid_booking_attempts_total{result="created"} 1');
    expect(output).toContain('railgrid_double_booking_prevented_total{reason="SEAT_TAKEN"} 1');
  });

  it('records HTTP request latency into cumulative histogram buckets', () => {
    observeHttpRequest(0.03); // <= 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5
    observeHttpRequest(0.4);  // <= 0.5, 1, 2.5, 5

    const output = renderApplicationMetrics();
    expect(output).toContain('# TYPE railgrid_http_request_duration_seconds histogram');
    expect(output).toContain('railgrid_http_request_duration_seconds_bucket{le="0.01"} 0');
    expect(output).toContain('railgrid_http_request_duration_seconds_bucket{le="0.05"} 1');
    expect(output).toContain('railgrid_http_request_duration_seconds_bucket{le="0.5"} 2');
    expect(output).toContain('railgrid_http_request_duration_seconds_bucket{le="+Inf"} 2');
    expect(output).toContain('railgrid_http_request_duration_seconds_count 2');
  });
});
