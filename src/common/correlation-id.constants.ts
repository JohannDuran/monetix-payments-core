export const CORRELATION_ID_CONFIG = {
  REQUEST_HEADER: 'x-correlation-id',
  RESPONSE_HEADER: 'X-Correlation-Id',
  ALLOWED_PATTERN: /^[a-zA-Z0-9._-]{1,128}$/,
  ROUTES_PATTERN: '*',
} as const;
