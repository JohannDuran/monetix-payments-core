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

export const TEST_PAYMENT_DOMAIN_FIXTURES = {
  PAYMENT_ID: '11111111-1111-4111-8111-111111111111',
  MERCHANT_ID: '22222222-2222-4222-8222-222222222222',
  IDEMPOTENCY_KEY: 'idem-key-001',
  REFERENCE: 'ORD-2026-0001',
  AMOUNT_CENTS: 25_000n,
  ALTERED_AMOUNT_CENTS: 30_000n,
  ZERO_AMOUNT_CENTS: 0n,
  CURRENCY_MXN: 'mxn',
  EXPECTED_CURRENCY_MXN: 'MXN',
  INVALID_CURRENCY: 'EUR',
  VALID_CARD_TOKEN: 'tok_visa_4242_sandbox',
  RAW_PAN_TOKEN: 'tok_4111111111111111',
  MALFORMED_TOKEN: 'invalid_token',
  ACQUIRER_TX_ID: 'acq_tx_987654',
  ACQUIRER_REVERSAL_ID: 'acq_rev_123456',
  DECLINE_REASON: 'INSUFFICIENT_FUNDS',
  TIMEOUT_REASON: 'ACQUIRER_TIMEOUT_5000MS',
  EXPECTED_HASH_LENGTH: 64,
} as const;

export const TEST_PAYMENT_APPLICATION_FIXTURES = {
  MERCHANT_ID: '22222222-2222-4222-8222-222222222222',
  IDEMPOTENCY_KEY: 'idem-app-001',
  REFERENCE: 'ORD-APP-001',
  AMOUNT_CENTS: 25_000n,
  ALTERED_AMOUNT_CENTS: 99_000n,
  CURRENCY: 'MXN',
  CARD_TOKEN: 'tok_mastercard_5555_sandbox',
  ACQUIRER_TX_ID: 'acq_ok_001',
  ACQUIRER_DECLINE_TX_ID: 'acq_dec_002',
  ACQUIRER_REVERSAL_ID: 'acq_rev_003',
  DECLINE_REASON: 'DO_NOT_HONOR',
  TIMEOUT_REASON: 'ACQUIRER_TIMEOUT_5000MS',
  REDIS_DOWN_ERROR: 'Redis connection closed',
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
  PAYMENT_DOMAIN_SUITE: 'Payments Domain: Money, CardToken, Hash & PaymentOrder (unit)',
  MONEY_VALIDATES_CENTS_AND_CURRENCY:
    'valida centavos enteros positivos y normaliza la moneda ISO-4217',
  CARD_TOKEN_REJECTS_RAW_PAN: 'acepta tok_ opaco y rechaza tokens con formato PAN o sin prefijo',
  HASH_DETECTS_PAYLOAD_CHANGES:
    'genera SHA-256 determinista y detecta cambios en el cuerpo para HTTP 422',
  PAYMENT_ORDER_TRANSITIONS:
    'aplica transiciones válidas (APPROVED, DECLINED, PENDING_REVERSAL -> REVERSED) y bloquea inválidas',
  PAYMENT_APPLICATION_SUITE: 'Payments Application: CreatePayment & ReversePayment (unit)',
  CREATES_APPROVED_PAYMENT_AND_PUBLISHES_EVENT:
    'aprueba el cobro, persiste respuesta y publica payment.status-changed',
  CREATES_DECLINED_PAYMENT_AND_PUBLISHES_EVENT:
    'registra cobro DECLINED y publica payment.status-changed',
  REPLAYS_FROM_POSTGRES_AFTER_REDIS_FLUSH:
    'devuelve respuesta original desde PostgreSQL tras fallo/flush de Redis sin volver a cobrar',
  THROWS_422_ON_IDEMPOTENCY_PAYLOAD_CONFLICT:
    'lanza IdempotencyConflictError (422) cuando cambia el cuerpo con la misma Idempotency-Key',
  MARKS_PENDING_REVERSAL_AND_SCHEDULES_ON_TIMEOUT:
    'deja PENDING_REVERSAL ante timeout de 5s, agenda reverso y no publica evento aún',
  REVERSES_PENDING_PAYMENT_AND_PUBLISHES_EVENT:
    'transiciona PENDING_REVERSAL a REVERSED y publica payment.status-changed',
} as const;
