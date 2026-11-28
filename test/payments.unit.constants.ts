export const TEST_PRISMA_CONFIG = {
  VALID_DATABASE_URL:
    'postgresql://monetix_admin:monetix_dev_password@127.0.0.1:5432/monetix_payments?schema=public',
  POOL_MAX_OVERRIDE: '15',
  IDLE_TIMEOUT_OVERRIDE: '45000',
  CONNECTION_TIMEOUT_OVERRIDE: '8000',
  DEVELOPMENT_ENV: 'development',
  PRODUCTION_ENV: 'production',
  DISCONNECT_FAILURE_MESSAGE: 'Simulated disconnect error',
} as const;

export const TEST_SUITE_LABELS = {
  SUITE_NAME: 'PrismaService (unit)',
  REJECTS_MISSING_DATABASE_URL: 'lanza error si DATABASE_URL no está configurada',
  INITIALIZES_AND_CLOSES_CLEANLY: 'inicializa con PrismaPg y cierra el pool en onModuleDestroy',
  CLOSES_POOL_ON_DISCONNECT_ERROR: 'cierra el pool incluso si $disconnect falla en onModuleDestroy',
} as const;
