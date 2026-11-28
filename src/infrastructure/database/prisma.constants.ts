export const PRISMA_POOL_DEFAULTS = {
  MAX: 10,
  IDLE_TIMEOUT_MS: 30_000,
  CONNECTION_TIMEOUT_MS: 5_000,
} as const;

export const PRISMA_ENV_KEYS = {
  DATABASE_URL: 'DATABASE_URL',
  DB_POOL_MAX: 'DB_POOL_MAX',
  DB_POOL_IDLE_TIMEOUT_MS: 'DB_POOL_IDLE_TIMEOUT_MS',
  DB_POOL_CONNECTION_TIMEOUT_MS: 'DB_POOL_CONNECTION_TIMEOUT_MS',
  NODE_ENV: 'NODE_ENV',
} as const;

export const PRISMA_ADAPTER_CONFIG = {
  SCHEMA_QUERY_PARAM: 'schema',
  DEVELOPMENT_ENV: 'development',
  DISPOSE_EXTERNAL_POOL: false,
} as const;

export const PRISMA_LOG_LEVELS = {
  DEVELOPMENT: ['warn', 'error'],
  DEFAULT: ['error'],
} as const;

export const PRISMA_MESSAGES = {
  DATABASE_URL_REQUIRED: 'DATABASE_URL is required to initialize PrismaService.',
  CONNECTED: 'PostgreSQL connection established via PrismaPg driver adapter.',
  DISCONNECTED: 'PostgreSQL connection pool closed cleanly.',
  POOL_ERROR_PREFIX: 'Unexpected PostgreSQL pool error:',
  CONNECTION_ERROR_PREFIX: 'Unexpected PostgreSQL connection error:',
} as const;
