export const DATABASE_ENV_KEYS = {
  DATABASE_URL: 'DATABASE_URL',
  DB_POOL_MAX: 'DB_POOL_MAX',
  DB_POOL_IDLE_TIMEOUT_MS: 'DB_POOL_IDLE_TIMEOUT_MS',
  DB_POOL_CONNECTION_TIMEOUT_MS: 'DB_POOL_CONNECTION_TIMEOUT_MS',
  NODE_ENV: 'NODE_ENV',
} as const;

export const DATABASE_DEFAULTS = {
  TYPE: 'postgres',
  POOL_MAX: 10,
  IDLE_TIMEOUT_MS: 30_000,
  CONNECTION_TIMEOUT_MS: 5_000,
  DEVELOPMENT_ENV: 'development',
  DEFAULT_CURRENCY: 'MXN',
  DEFAULT_BALANCE_CENTS: '0',
  SYNCHRONIZE: false,
  MIGRATIONS_RUN: false,
  MIGRATIONS_TABLE_NAME: 'typeorm_migrations',
} as const;

export const DATABASE_LOG_LEVELS = {
  DEVELOPMENT: ['error', 'warn'],
  DEFAULT: ['error'],
} as const;

export const DATABASE_TABLES = {
  MERCHANTS: 'merchants',
  ACCOUNTS: 'accounts',
  PAYMENT_ORDERS: 'payment_orders',
  LEDGER_ENTRIES: 'ledger_entries',
  PROCESSED_EVENTS: 'processed_events',
} as const;

export const DATABASE_ENUMS = {
  PAYMENT_STATUS_TYPE: 'payment_status_enum',
  LEDGER_ENTRY_TYPE: 'ledger_entry_type_enum',
} as const;

export const PAYMENT_STATUS = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  DECLINED: 'DECLINED',
  PENDING_REVERSAL: 'PENDING_REVERSAL',
  REVERSED: 'REVERSED',
} as const;

export type PaymentStatus = (typeof PAYMENT_STATUS)[keyof typeof PAYMENT_STATUS];

export const LEDGER_ENTRY_TYPE = {
  CREDIT: 'CREDIT',
  DEBIT: 'DEBIT',
} as const;

export type LedgerEntryType = (typeof LEDGER_ENTRY_TYPE)[keyof typeof LEDGER_ENTRY_TYPE];

export const DATABASE_COLUMN_TYPES = {
  UUID: 'uuid',
  VARCHAR: 'varchar',
  CHAR: 'char',
  BOOLEAN: 'boolean',
  BIGINT: 'bigint',
  ENUM: 'enum',
  JSONB: 'jsonb',
  TIMESTAMPTZ: 'timestamptz',
} as const;

export const DATABASE_COLUMN_LENGTHS = {
  CODE: 64,
  NAME: 160,
  CURRENCY: 3,
  IDEMPOTENCY_KEY: 128,
  REQUEST_HASH: 64,
  REFERENCE: 128,
  CARD_TOKEN: 128,
  ACQUIRER_TX_ID: 160,
  FAILURE_REASON: 255,
  EVENT_ID: 160,
  TOPIC: 120,
  CONSUMER_GROUP: 120,
  DESCRIPTION: 255,
} as const;

export const DATABASE_MESSAGES = {
  DATABASE_URL_REQUIRED: 'DATABASE_URL is required to initialize TypeORM.',
} as const;
