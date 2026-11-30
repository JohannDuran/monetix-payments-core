export const DEV_TOKEN_CONFIG = {
  DEFAULT_MERCHANT_ID: '22222222-2222-4222-8222-222222222222',
  MERCHANT_ARG_INDEX: 2,
  TTL_ARG_INDEX: 3,
  NEWLINE: '\n',
} as const;

export const DEV_TOKEN_MESSAGES = {
  FAILED: 'No se pudo generar el token de desarrollo:',
} as const;

export const DEV_TOKEN_EXIT_CODES = {
  ERROR: 1,
} as const;
