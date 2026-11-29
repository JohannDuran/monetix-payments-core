export const TYPEORM_SETTLEMENT_ENV_KEYS = {
  KAFKA_SETTLEMENT_GROUP_ID: 'KAFKA_SETTLEMENT_GROUP_ID',
} as const;

export const TYPEORM_SETTLEMENT_ERRORS = {
  MISSING_CONSUMER_GROUP:
    'KAFKA_SETTLEMENT_GROUP_ID environment variable is required to initialize settlement repository.',
} as const;

export const TYPEORM_SETTLEMENT_CONFIG = {
  TOPIC: 'payment.status-changed',
  LOCK_MODE: 'pessimistic_write',
  PG_UNIQUE_VIOLATION_CODE: '23505',
  LEDGER_DESCRIPTION_PREFIX: 'Settlement credit for payment reference:',
  ORDER_ASC: 'ASC',
} as const;
