export const OBSERVABILITY_ROUTES = {
  HEALTH: 'health',
  METRICS: 'metrics',
} as const;

export const OBSERVABILITY_HEALTH = {
  SERVICE_NAME: 'monetix-payments-core',
  STATUS_OK: 'ok',
  STATUS_DEGRADED: 'degraded',
  COMPONENT_UP: 'up',
  COMPONENT_DOWN: 'down',
  DB_PING_QUERY: 'SELECT 1',
  DB_UNAVAILABLE_MESSAGE: 'Database health check failed',
} as const;

export const OBSERVABILITY_METRICS = {
  PREFIX: 'monetix_',
  HTTP_REQUESTS_TOTAL_NAME: 'monetix_http_requests_total',
  HTTP_REQUESTS_TOTAL_HELP: 'Total number of HTTP requests handled by monetix-payments-core',
  HTTP_REQUEST_DURATION_NAME: 'monetix_http_request_duration_seconds',
  HTTP_REQUEST_DURATION_HELP: 'HTTP request latency in seconds',
  LABELS: ['method', 'route', 'status_code'] as const,
  DURATION_BUCKETS: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5] as const,
  CONTENT_TYPE_HEADER: 'Content-Type',
  UNKNOWN_ROUTE: 'unknown',
  NANOSECONDS_PER_SECOND: 1_000_000_000,
  ERROR_STATUS_FALLBACK: 500,
} as const;
