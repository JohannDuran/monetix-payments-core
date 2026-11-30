/**
 * Constantes externalizadas para el interceptor y filtro de excepciones con `trace-id`.
 */
export const TRACE_INTERCEPTOR_LOG_EVENTS = {
  REQUEST_COMPLETED: 'http.request.completed',
  REQUEST_FAILED: 'http.request.failed',
} as const;

export const TRACE_ERROR_RESPONSE_KEYS = {
  TRACE_ID: 'traceId',
  STATUS_CODE: 'statusCode',
  MESSAGE: 'message',
  TIMESTAMP: 'timestamp',
  PATH: 'path',
} as const;

export const TRACE_ERROR_MESSAGES = {
  INTERNAL_SERVER_ERROR: 'Internal server error',
  REQUEST_ERROR: 'Request error',
} as const;
