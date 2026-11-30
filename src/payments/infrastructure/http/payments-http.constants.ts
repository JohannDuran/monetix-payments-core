export const PAYMENTS_HTTP_ROUTES = {
  BASE: 'v1/payments',
  BY_ID: ':id',
  ID_PARAM: 'id',
} as const;

export const PAYMENTS_HTTP_HEADERS = {
  IDEMPOTENCY_KEY: 'idempotency-key',
  IDEMPOTENCY_REPLAYED: 'X-Idempotency-Replayed',
  REPLAYED_TRUE: 'true',
} as const;

export const PAYMENTS_DTO_RULES = {
  MIN_AMOUNT_CENTS: 1,
  CURRENCY_LENGTH: 3,
  MAX_REFERENCE_LENGTH: 128,
  MAX_CARD_TOKEN_LENGTH: 128,
  MAX_IDEMPOTENCY_KEY_LENGTH: 128,
} as const;

export const PAYMENTS_RAW_AMOUNT_VALIDATION = {
  FIELD_NAME: 'amount',
  ENCODING: 'utf8',
  STRICT_INTEGER_PATTERN: /^\d+$/,
  RAW_FIELD_REGEX: /"amount"\s*:\s*([^,}\s]+)/,
} as const;

export const PAYMENTS_HTTP_MESSAGES = {
  MISSING_IDEMPOTENCY_KEY: 'Header Idempotency-Key is required.',
  INVALID_IDEMPOTENCY_KEY: 'Header Idempotency-Key exceeds maximum allowed length.',
  INVALID_AMOUNT_FORMAT:
    'amount must be an integer in cents without decimal point or scientific notation.',
  PAYMENT_NOT_FOUND: 'Payment order not found.',
} as const;
