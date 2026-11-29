export const PAYMENT_APPLICATION_EVENTS = {
  STATUS_CHANGED_TYPE: 'payment.status-changed',
  EVENT_ID_SEPARATOR: ':',
} as const;

export const PAYMENT_APPLICATION_DEFAULTS = {
  REVERSAL_REASON_FALLBACK: 'ACQUIRER_REVERSAL_FAILED',
} as const;

export const PAYMENT_APPLICATION_LOG_MESSAGES = {
  CACHE_READ_FAILED: 'Redis idempotency cache read failed; falling back to PostgreSQL.',
  CACHE_WRITE_FAILED: 'Redis idempotency cache write failed after PostgreSQL persistence.',
  LOCK_ACQUIRE_FAILED:
    'Redis distributed lock unavailable; falling back to PostgreSQL unique constraint.',
  LOCK_RELEASE_FAILED: 'Redis distributed lock release failed; lock will expire via TTL.',
} as const;
