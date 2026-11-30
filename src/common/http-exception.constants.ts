export const HTTP_EXCEPTION_DEFAULTS = {
  INTERNAL_ERROR_NAME: 'InternalServerError',
  INTERNAL_ERROR_MESSAGE: 'Internal server error',
  UNKNOWN_ERROR_NAME: 'Error',
  UNKNOWN_PATH: 'unknown',
} as const;

export const HTTP_EXCEPTION_LOG_MESSAGES = {
  UNHANDLED_SERVER_ERROR: 'Unhandled server exception',
  CLIENT_HTTP_ERROR: 'Client HTTP exception',
} as const;
