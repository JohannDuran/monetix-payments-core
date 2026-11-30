export const E2E_ENV_KEYS = {
  REDIS_URL: 'REDIS_URL',
  JWT_SECRET: 'JWT_SECRET',
} as const;

export const E2E_ROUTES = {
  HEALTH: '/health',
  PAYMENTS: '/v1/payments',
  MERCHANTS_PREFIX: '/v1/merchants',
  BALANCE_SUFFIX: 'balance',
} as const;

export const E2E_HEADERS = {
  CONTENT_TYPE: 'Content-Type',
  APPLICATION_JSON: 'application/json',
  IDEMPOTENCY_KEY: 'Idempotency-Key',
  IDEMPOTENCY_REPLAYED: 'x-idempotency-replayed',
  TRACE_ID: 'x-trace-id',
  AUTHORIZATION: 'Authorization',
  BEARER_PREFIX: 'Bearer ',
} as const;

export const E2E_IDS = {
  DEMO_MERCHANT_ID: '22222222-2222-4222-8222-222222222222',
  DEMO_ACCOUNT_ID: '33333333-3333-4333-8333-333333333333',
  DEMO_MERCHANT_CODE: 'MONETIX_DEMO_MX',
  DEMO_MERCHANT_NAME: 'Monetix Demo Merchant MX',
  DEMO_ACCOUNT_CODE: 'MAIN_MXN',
  DEMO_ACCOUNT_NAME: 'Cuenta Principal MXN',
  MISSING_MERCHANT_ID: '99999999-9999-4999-8999-999999999999',
  TRACE_ID: 'trace-e2e-suite-001',
} as const;

export const E2E_AMOUNTS = {
  VALID_CENTS: 25_000,
  VALID_CENTS_STRING: '25000',
  CONFLICT_CENTS: 99_900,
  TIMEOUT_CENTS: 15_000,
  INITIAL_BALANCE_CENTS: 0n,
  RAW_DECIMAL_AMOUNT: '250.00',
} as const;

export const E2E_TOKENS = {
  APPROVED_SANDBOX: 'tok_visa_e2e_4242',
  TIMEOUT_SANDBOX: 'tok_timeout_e2e_4242',
  PAN_LIKE_INVALID: '4111111111111111',
  FORBIDDEN_EXTRA_FIELD: 'cardNumber',
} as const;

export const E2E_PAYLOADS = {
  CURRENCY: 'MXN',
  REFERENCE_PREFIX: 'ORD-E2E-',
  IDEMPOTENCY_PREFIX: 'idem-e2e-',
} as const;

export const E2E_TIMINGS = {
  JEST_TIMEOUT_MS: 30_000,
  POLL_INTERVAL_MS: 250,
  REVERSAL_MAX_WAIT_MS: 6_000,
} as const;
