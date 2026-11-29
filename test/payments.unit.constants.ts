export const TEST_DATABASE_CONFIG = {
  VALID_DATABASE_URL:
    'postgresql://monetix_admin:monetix_dev_password@127.0.0.1:5432/monetix_payments?schema=public',
  POOL_MAX_OVERRIDE: '15',
  EXPECTED_POOL_MAX_OVERRIDE: 15,
  IDLE_TIMEOUT_OVERRIDE: '45000',
  EXPECTED_IDLE_TIMEOUT_OVERRIDE: 45_000,
  CONNECTION_TIMEOUT_OVERRIDE: '8000',
  EXPECTED_CONNECTION_TIMEOUT_OVERRIDE: 8_000,
  DEVELOPMENT_ENV: 'development',
  PRODUCTION_ENV: 'production',
  QUERY_LOG_LEVEL: 'query',
} as const;

export const TEST_PCI_FIXTURES = {
  SAMPLE_PAN_WITH_SPACES: '4111 1111 1111 1111',
  SAMPLE_PAN_MESSAGE_PREFIX: 'Declined card',
  SAMPLE_SECRET_VALUE: 'sandbox_secret_value',
  SAMPLE_AMOUNT_CENTS: 10050,
  SAMPLE_BIGINT_CENTS: 9_007_199_254_740_995n,
  SAMPLE_MERCHANT_ID: 'merchant-mx-001',
  SAMPLE_ERROR_PATH: '/v1/payments',
  SAMPLE_INTERNAL_DB_LEAK: 'password authentication failed for user monetix_admin',
} as const;

export const TEST_OBSERVABILITY_FIXTURES = {
  HTTP_METHOD: 'GET',
  HTTP_ROUTE: '/health',
  HTTP_STATUS_OK: 200,
  HTTP_DURATION_SECONDS: 0.042,
  DB_PING_RESULT: [{ '?column?': 1 }],
  DB_FAILURE_MESSAGE: 'Connection refused',
  EXPECTED_PROMETHEUS_CONTENT_TYPE: 'text/plain',
} as const;

export const TEST_SUITE_LABELS = {
  DATABASE_SUITE: 'TypeORM Configuration (unit)',
  REJECTS_MISSING_DATABASE_URL: 'lanza error si DATABASE_URL no está configurada',
  BUILDS_SAFE_TYPEORM_OPTIONS:
    'construye DataSourceOptions con pool overrides, synchronize=false y sin log de queries',
  USES_PRODUCTION_LOG_LEVELS: 'usa únicamente logs de error fuera de development',
  PCI_SUITE: 'PCI Sanitizer & GlobalHttpExceptionFilter (unit)',
  REDACTS_SENSITIVE_FIELDS_AND_PAN:
    'enmascara claves sensibles y posibles PAN preservando centavos enteros',
  MASKS_INTERNAL_SERVER_ERROR: 'oculta detalles internos en excepciones 500 no controladas',
  OBSERVABILITY_SUITE: 'Observability: HealthController & MetricsService (unit)',
  HEALTH_RETURNS_OK: 'retorna status ok cuando PostgreSQL responde SELECT 1',
  HEALTH_THROWS_503_ON_DB_FAILURE: 'lanza 503 ServiceUnavailable cuando PostgreSQL falla',
  METRICS_EXPOSES_PROMETHEUS_COUNTERS: 'registra y exporta métricas HTTP en formato Prometheus',
} as const;
