/**
 * Constantes externalizadas para la trazabilidad por `trace-id` (`x-trace-id`).
 */
export const TRACE_CONFIG = {
  REQUEST_HEADER: 'x-trace-id',
  RESPONSE_HEADER: 'X-Trace-Id',
  REQUEST_PROPERTY: 'traceId',
  LOG_FIELD: 'traceId',
  ALLOWED_PATTERN: /^[a-zA-Z0-9._-]{1,128}$/,
  ROUTES_PATTERN: '*',
} as const;
