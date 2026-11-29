export const REDIS_IDEMPOTENCY_ENV_KEYS = {
  REDIS_URL: 'REDIS_URL',
} as const;

export const REDIS_IDEMPOTENCY_DEFAULTS = {
  CACHE_KEY_PREFIX: 'monetix:idem:resp:',
  LOCK_KEY_PREFIX: 'monetix:idem:lock:',
  KEY_SEPARATOR: ':',
  CACHE_TTL_SECONDS: 86_400,
  LOCK_TTL_MS: 15_000,
  LOCK_VALUE: '1',
  OK_RESPONSE: 'OK',
  MAX_RETRIES_PER_REQUEST: 1,
  CONNECT_TIMEOUT_MS: 2_000,
  LAZY_CONNECT: true,
} as const;

export const REDIS_IDEMPOTENCY_ERRORS = {
  MISSING_REDIS_URL: 'REDIS_URL environment variable is required for RedisIdempotencyCache.',
} as const;

export const REDIS_IDEMPOTENCY_LOG_MESSAGES = {
  CLIENT_ERROR_PREFIX: 'Redis idempotency client error:',
  DISCONNECTED: 'Redis idempotency client closed cleanly.',
} as const;
