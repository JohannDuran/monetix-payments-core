/**
 * Suite de pruebas unitarias del núcleo `monetix-payments-core`.
 *
 * Cubre la configuración segura de TypeORM, el sanitizador PCI-DSS y filtro global HTTP,
 * la observabilidad (`/health` y Prometheus `/metrics`) y el dominio hexagonal de pagos.
 */
import { type ArgumentsHost, HttpStatus, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { DataSource } from 'typeorm';
import { HTTP_EXCEPTION_DEFAULTS } from '../src/common/http-exception.constants';
import { GlobalHttpExceptionFilter } from '../src/common/http-exception.filter';
import { sanitizeForLogs, sanitizeTextForLogs } from '../src/common/pci-sanitizer';
import { PCI_SANITIZER_REPLACEMENTS } from '../src/common/pci-sanitizer.constants';
import {
  DATABASE_DEFAULTS,
  DATABASE_ENV_KEYS,
  DATABASE_LOG_LEVELS,
  DATABASE_MESSAGES,
} from '../src/infrastructure/database/database.constants';
import { buildTypeOrmOptionsFromConfig } from '../src/infrastructure/database/typeorm.config';
import { HealthController } from '../src/observability/health.controller';
import { MetricsService } from '../src/observability/metrics.service';
import {
  OBSERVABILITY_HEALTH,
  OBSERVABILITY_METRICS,
} from '../src/observability/observability.constants';
import { CardToken } from '../src/payments/domain/card-token.value-object';
import { Money } from '../src/payments/domain/money.value-object';
import { PaymentOrder } from '../src/payments/domain/payment-order.entity';
import { DOMAIN_PAYMENT_STATUS } from '../src/payments/domain/payment.constants';
import {
  InvalidCardTokenError,
  InvalidPaymentAmountError,
  InvalidPaymentCurrencyError,
  InvalidPaymentStateTransitionError,
} from '../src/payments/domain/payment.errors';
import { computePaymentRequestHash } from '../src/payments/domain/request-hash';
import {
  TEST_DATABASE_CONFIG,
  TEST_OBSERVABILITY_FIXTURES,
  TEST_PAYMENT_DOMAIN_FIXTURES,
  TEST_PCI_FIXTURES,
  TEST_SUITE_LABELS,
} from './payments.unit.constants';

/**
 * Pruebas unitarias de construcción de `DataSourceOptions` para TypeORM + PostgreSQL.
 */
describe(TEST_SUITE_LABELS.DATABASE_SUITE, () => {
  const originalDatabaseUrl = process.env[DATABASE_ENV_KEYS.DATABASE_URL];
  const originalNodeEnv = process.env[DATABASE_ENV_KEYS.NODE_ENV];

  afterEach(() => {
    if (originalDatabaseUrl === undefined) {
      delete process.env[DATABASE_ENV_KEYS.DATABASE_URL];
    } else {
      process.env[DATABASE_ENV_KEYS.DATABASE_URL] = originalDatabaseUrl;
    }

    if (originalNodeEnv === undefined) {
      delete process.env[DATABASE_ENV_KEYS.NODE_ENV];
    } else {
      process.env[DATABASE_ENV_KEYS.NODE_ENV] = originalNodeEnv;
    }

    jest.restoreAllMocks();
  });

  /** Verifica que se rechace la inicialización cuando falta `DATABASE_URL`. */
  it(TEST_SUITE_LABELS.REJECTS_MISSING_DATABASE_URL, () => {
    delete process.env[DATABASE_ENV_KEYS.DATABASE_URL];
    const configService = new ConfigService({});

    expect(() => buildTypeOrmOptionsFromConfig(configService)).toThrow(
      DATABASE_MESSAGES.DATABASE_URL_REQUIRED,
    );
  });

  /** Verifica pool overrides, `synchronize: false` y ausencia de logs de queries SQL por PCI-DSS. */
  it(TEST_SUITE_LABELS.BUILDS_SAFE_TYPEORM_OPTIONS, () => {
    delete process.env[DATABASE_ENV_KEYS.NODE_ENV];
    const configService = new ConfigService({
      [DATABASE_ENV_KEYS.DATABASE_URL]: TEST_DATABASE_CONFIG.VALID_DATABASE_URL,
      [DATABASE_ENV_KEYS.DB_POOL_MAX]: TEST_DATABASE_CONFIG.POOL_MAX_OVERRIDE,
      [DATABASE_ENV_KEYS.DB_POOL_IDLE_TIMEOUT_MS]: TEST_DATABASE_CONFIG.IDLE_TIMEOUT_OVERRIDE,
      [DATABASE_ENV_KEYS.DB_POOL_CONNECTION_TIMEOUT_MS]:
        TEST_DATABASE_CONFIG.CONNECTION_TIMEOUT_OVERRIDE,
      [DATABASE_ENV_KEYS.NODE_ENV]: TEST_DATABASE_CONFIG.DEVELOPMENT_ENV,
    });

    const options = buildTypeOrmOptionsFromConfig(configService);
    const extra = options.extra as Record<string, number>;

    expect(options.type).toBe(DATABASE_DEFAULTS.TYPE);
    expect(options.synchronize).toBe(false);
    expect(options.logging).toEqual([...DATABASE_LOG_LEVELS.DEVELOPMENT]);
    expect(options.logging).not.toContain(TEST_DATABASE_CONFIG.QUERY_LOG_LEVEL);
    expect(extra.max).toBe(TEST_DATABASE_CONFIG.EXPECTED_POOL_MAX_OVERRIDE);
    expect(extra.idleTimeoutMillis).toBe(TEST_DATABASE_CONFIG.EXPECTED_IDLE_TIMEOUT_OVERRIDE);
    expect(extra.connectionTimeoutMillis).toBe(
      TEST_DATABASE_CONFIG.EXPECTED_CONNECTION_TIMEOUT_OVERRIDE,
    );
  });

  /** Verifica que fuera de `development` solo se emitan logs de nivel `error`. */
  it(TEST_SUITE_LABELS.USES_PRODUCTION_LOG_LEVELS, () => {
    delete process.env[DATABASE_ENV_KEYS.NODE_ENV];
    const configService = new ConfigService({
      [DATABASE_ENV_KEYS.DATABASE_URL]: TEST_DATABASE_CONFIG.VALID_DATABASE_URL,
      [DATABASE_ENV_KEYS.NODE_ENV]: TEST_DATABASE_CONFIG.PRODUCTION_ENV,
    });

    const options = buildTypeOrmOptionsFromConfig(configService);
    expect(options.logging).toEqual([...DATABASE_LOG_LEVELS.DEFAULT]);
  });
});

/**
 * Pruebas unitarias de sanitización PCI-DSS en logs y enmascaramiento de errores 500.
 */
describe(TEST_SUITE_LABELS.PCI_SUITE, () => {
  /** Verifica redacción de claves sensibles y posibles PAN preservando montos en centavos enteros. */
  it(TEST_SUITE_LABELS.REDACTS_SENSITIVE_FIELDS_AND_PAN, () => {
    const sanitizedText = sanitizeTextForLogs(
      `${TEST_PCI_FIXTURES.SAMPLE_PAN_MESSAGE_PREFIX} ${TEST_PCI_FIXTURES.SAMPLE_PAN_WITH_SPACES}`,
    );
    expect(sanitizedText).toContain(PCI_SANITIZER_REPLACEMENTS.REDACTED_PAN);
    expect(sanitizedText).not.toContain(TEST_PCI_FIXTURES.SAMPLE_PAN_WITH_SPACES);

    const sanitizedPayload = sanitizeForLogs({
      merchantId: TEST_PCI_FIXTURES.SAMPLE_MERCHANT_ID,
      amountCents: TEST_PCI_FIXTURES.SAMPLE_AMOUNT_CENTS,
      availableCents: TEST_PCI_FIXTURES.SAMPLE_BIGINT_CENTS,
      authorization: TEST_PCI_FIXTURES.SAMPLE_SECRET_VALUE,
      nested: {
        secret: TEST_PCI_FIXTURES.SAMPLE_SECRET_VALUE,
        note: TEST_PCI_FIXTURES.SAMPLE_PAN_WITH_SPACES,
      },
    }) as Record<string, unknown>;

    expect(sanitizedPayload.merchantId).toBe(TEST_PCI_FIXTURES.SAMPLE_MERCHANT_ID);
    expect(sanitizedPayload.amountCents).toBe(TEST_PCI_FIXTURES.SAMPLE_AMOUNT_CENTS);
    expect(sanitizedPayload.availableCents).toBe(TEST_PCI_FIXTURES.SAMPLE_BIGINT_CENTS.toString());
    expect(sanitizedPayload.authorization).toBe(PCI_SANITIZER_REPLACEMENTS.REDACTED_VALUE);

    const nested = sanitizedPayload.nested as Record<string, unknown>;
    expect(nested.secret).toBe(PCI_SANITIZER_REPLACEMENTS.REDACTED_VALUE);
    expect(nested.note).toBe(PCI_SANITIZER_REPLACEMENTS.REDACTED_PAN);
  });

  /** Verifica que las excepciones 500 no controladas nunca filtren detalles internos al cliente. */
  it(TEST_SUITE_LABELS.MASKS_INTERNAL_SERVER_ERROR, () => {
    const filter = new GlobalHttpExceptionFilter();
    const jsonMock = jest.fn();
    const statusMock = jest.fn().mockReturnValue({ json: jsonMock });

    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status: statusMock }),
        getRequest: () => ({ originalUrl: TEST_PCI_FIXTURES.SAMPLE_ERROR_PATH }),
      }),
    } as unknown as ArgumentsHost;

    filter.catch(new Error(TEST_PCI_FIXTURES.SAMPLE_INTERNAL_DB_LEAK), host);

    expect(statusMock).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        error: HTTP_EXCEPTION_DEFAULTS.INTERNAL_ERROR_NAME,
        message: HTTP_EXCEPTION_DEFAULTS.INTERNAL_ERROR_MESSAGE,
        path: TEST_PCI_FIXTURES.SAMPLE_ERROR_PATH,
      }),
    );
  });
});

/**
 * Pruebas unitarias de observabilidad: healthcheck contra PostgreSQL y métricas Prometheus.
 */
describe(TEST_SUITE_LABELS.OBSERVABILITY_SUITE, () => {
  /** Verifica respuesta `status: ok` y `database: up` cuando `SELECT 1` responde correctamente. */
  it(TEST_SUITE_LABELS.HEALTH_RETURNS_OK, async () => {
    const dataSourceStub = {
      query: jest.fn().mockResolvedValue(TEST_OBSERVABILITY_FIXTURES.DB_PING_RESULT),
    } as unknown as DataSource;

    const controller = new HealthController(dataSourceStub);
    const result = await controller.check();

    expect(result.status).toBe(OBSERVABILITY_HEALTH.STATUS_OK);
    expect(result.service).toBe(OBSERVABILITY_HEALTH.SERVICE_NAME);
    expect(result.checks.database).toBe(OBSERVABILITY_HEALTH.COMPONENT_UP);
  });

  /** Verifica que `/health` lance `503 ServiceUnavailableException` cuando falla la conexión a DB. */
  it(TEST_SUITE_LABELS.HEALTH_THROWS_503_ON_DB_FAILURE, async () => {
    const dataSourceStub = {
      query: jest.fn().mockRejectedValue(new Error(TEST_OBSERVABILITY_FIXTURES.DB_FAILURE_MESSAGE)),
    } as unknown as DataSource;

    const controller = new HealthController(dataSourceStub);

    await expect(controller.check()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  /** Verifica registro y exportación en texto Prometheus del contador e histograma HTTP. */
  it(TEST_SUITE_LABELS.METRICS_EXPOSES_PROMETHEUS_COUNTERS, async () => {
    const metricsService = new MetricsService();
    metricsService.recordHttpRequest(
      TEST_OBSERVABILITY_FIXTURES.HTTP_METHOD,
      TEST_OBSERVABILITY_FIXTURES.HTTP_ROUTE,
      TEST_OBSERVABILITY_FIXTURES.HTTP_STATUS_OK,
      TEST_OBSERVABILITY_FIXTURES.HTTP_DURATION_SECONDS,
    );

    const payload = await metricsService.getMetrics();
    expect(payload).toContain(OBSERVABILITY_METRICS.HTTP_REQUESTS_TOTAL_NAME);
    expect(payload).toContain(OBSERVABILITY_METRICS.HTTP_REQUEST_DURATION_NAME);
    expect(metricsService.getContentType()).toContain(
      TEST_OBSERVABILITY_FIXTURES.EXPECTED_PROMETHEUS_CONTENT_TYPE,
    );
  });
});

/**
 * Pruebas unitarias del dominio hexagonal puro de `payments`.
 */
describe(TEST_SUITE_LABELS.PAYMENT_DOMAIN_SUITE, () => {
  /** Verifica que `Money` exija centavos `bigint > 0n` y normalice moneda ISO-4217 soportada. */
  it(TEST_SUITE_LABELS.MONEY_VALIDATES_CENTS_AND_CURRENCY, () => {
    const money = Money.create(
      TEST_PAYMENT_DOMAIN_FIXTURES.AMOUNT_CENTS,
      TEST_PAYMENT_DOMAIN_FIXTURES.CURRENCY_MXN,
    );

    expect(money.amountCents).toBe(TEST_PAYMENT_DOMAIN_FIXTURES.AMOUNT_CENTS);
    expect(money.currency).toBe(TEST_PAYMENT_DOMAIN_FIXTURES.EXPECTED_CURRENCY_MXN);

    expect(() =>
      Money.create(
        TEST_PAYMENT_DOMAIN_FIXTURES.ZERO_AMOUNT_CENTS,
        TEST_PAYMENT_DOMAIN_FIXTURES.CURRENCY_MXN,
      ),
    ).toThrow(InvalidPaymentAmountError);

    expect(() =>
      Money.create(
        TEST_PAYMENT_DOMAIN_FIXTURES.AMOUNT_CENTS,
        TEST_PAYMENT_DOMAIN_FIXTURES.INVALID_CURRENCY,
      ),
    ).toThrow(InvalidPaymentCurrencyError);
  });

  /** Verifica que `CardToken` acepte solo tokens `tok_...` y rechace formatos similares a PAN. */
  it(TEST_SUITE_LABELS.CARD_TOKEN_REJECTS_RAW_PAN, () => {
    const token = CardToken.create(TEST_PAYMENT_DOMAIN_FIXTURES.VALID_CARD_TOKEN);
    expect(token.value).toBe(TEST_PAYMENT_DOMAIN_FIXTURES.VALID_CARD_TOKEN);

    expect(() => CardToken.create(TEST_PAYMENT_DOMAIN_FIXTURES.RAW_PAN_TOKEN)).toThrow(
      InvalidCardTokenError,
    );
    expect(() => CardToken.create(TEST_PAYMENT_DOMAIN_FIXTURES.MALFORMED_TOKEN)).toThrow(
      InvalidCardTokenError,
    );
  });

  /** Verifica que el hash SHA-256 canónico sea determinista y detecte alteraciones del cuerpo (422). */
  it(TEST_SUITE_LABELS.HASH_DETECTS_PAYLOAD_CHANGES, () => {
    const hashA = computePaymentRequestHash({
      merchantId: TEST_PAYMENT_DOMAIN_FIXTURES.MERCHANT_ID,
      amountCents: TEST_PAYMENT_DOMAIN_FIXTURES.AMOUNT_CENTS,
      currency: TEST_PAYMENT_DOMAIN_FIXTURES.CURRENCY_MXN,
      reference: TEST_PAYMENT_DOMAIN_FIXTURES.REFERENCE,
      cardToken: TEST_PAYMENT_DOMAIN_FIXTURES.VALID_CARD_TOKEN,
    });
    const hashSame = computePaymentRequestHash({
      merchantId: TEST_PAYMENT_DOMAIN_FIXTURES.MERCHANT_ID,
      amountCents: TEST_PAYMENT_DOMAIN_FIXTURES.AMOUNT_CENTS,
      currency: TEST_PAYMENT_DOMAIN_FIXTURES.EXPECTED_CURRENCY_MXN,
      reference: TEST_PAYMENT_DOMAIN_FIXTURES.REFERENCE,
      cardToken: TEST_PAYMENT_DOMAIN_FIXTURES.VALID_CARD_TOKEN,
    });
    const hashDifferent = computePaymentRequestHash({
      merchantId: TEST_PAYMENT_DOMAIN_FIXTURES.MERCHANT_ID,
      amountCents: TEST_PAYMENT_DOMAIN_FIXTURES.ALTERED_AMOUNT_CENTS,
      currency: TEST_PAYMENT_DOMAIN_FIXTURES.EXPECTED_CURRENCY_MXN,
      reference: TEST_PAYMENT_DOMAIN_FIXTURES.REFERENCE,
      cardToken: TEST_PAYMENT_DOMAIN_FIXTURES.VALID_CARD_TOKEN,
    });

    expect(hashA).toHaveLength(TEST_PAYMENT_DOMAIN_FIXTURES.EXPECTED_HASH_LENGTH);
    expect(hashA).toBe(hashSame);
    expect(hashA).not.toBe(hashDifferent);
  });

  /** Verifica la máquina de estados (`APPROVED`, `DECLINED`, `PENDING_REVERSAL -> REVERSED`) y eventos publicables. */
  it(TEST_SUITE_LABELS.PAYMENT_ORDER_TRANSITIONS, () => {
    const hash = computePaymentRequestHash({
      merchantId: TEST_PAYMENT_DOMAIN_FIXTURES.MERCHANT_ID,
      amountCents: TEST_PAYMENT_DOMAIN_FIXTURES.AMOUNT_CENTS,
      currency: TEST_PAYMENT_DOMAIN_FIXTURES.EXPECTED_CURRENCY_MXN,
      reference: TEST_PAYMENT_DOMAIN_FIXTURES.REFERENCE,
      cardToken: TEST_PAYMENT_DOMAIN_FIXTURES.VALID_CARD_TOKEN,
    });

    const approvedOrder = PaymentOrder.create({
      id: TEST_PAYMENT_DOMAIN_FIXTURES.PAYMENT_ID,
      merchantId: TEST_PAYMENT_DOMAIN_FIXTURES.MERCHANT_ID,
      idempotencyKey: TEST_PAYMENT_DOMAIN_FIXTURES.IDEMPOTENCY_KEY,
      requestHash: hash,
      reference: TEST_PAYMENT_DOMAIN_FIXTURES.REFERENCE,
      amountCents: TEST_PAYMENT_DOMAIN_FIXTURES.AMOUNT_CENTS,
      currency: TEST_PAYMENT_DOMAIN_FIXTURES.EXPECTED_CURRENCY_MXN,
      cardToken: TEST_PAYMENT_DOMAIN_FIXTURES.VALID_CARD_TOKEN,
    });

    expect(approvedOrder.status).toBe(DOMAIN_PAYMENT_STATUS.PENDING);
    expect(approvedOrder.shouldPublishStatusChangedEvent()).toBe(false);

    approvedOrder.approve(TEST_PAYMENT_DOMAIN_FIXTURES.ACQUIRER_TX_ID);
    expect(approvedOrder.status).toBe(DOMAIN_PAYMENT_STATUS.APPROVED);
    expect(approvedOrder.shouldPublishStatusChangedEvent()).toBe(true);
    expect(() => approvedOrder.decline(TEST_PAYMENT_DOMAIN_FIXTURES.DECLINE_REASON)).toThrow(
      InvalidPaymentStateTransitionError,
    );

    const timeoutOrder = PaymentOrder.create({
      id: TEST_PAYMENT_DOMAIN_FIXTURES.PAYMENT_ID,
      merchantId: TEST_PAYMENT_DOMAIN_FIXTURES.MERCHANT_ID,
      idempotencyKey: TEST_PAYMENT_DOMAIN_FIXTURES.IDEMPOTENCY_KEY,
      requestHash: hash,
      reference: TEST_PAYMENT_DOMAIN_FIXTURES.REFERENCE,
      amountCents: TEST_PAYMENT_DOMAIN_FIXTURES.AMOUNT_CENTS,
      currency: TEST_PAYMENT_DOMAIN_FIXTURES.EXPECTED_CURRENCY_MXN,
      cardToken: TEST_PAYMENT_DOMAIN_FIXTURES.VALID_CARD_TOKEN,
    });

    timeoutOrder.markPendingReversal(TEST_PAYMENT_DOMAIN_FIXTURES.TIMEOUT_REASON);
    expect(timeoutOrder.status).toBe(DOMAIN_PAYMENT_STATUS.PENDING_REVERSAL);
    expect(timeoutOrder.shouldPublishStatusChangedEvent()).toBe(false);

    timeoutOrder.markReversed(TEST_PAYMENT_DOMAIN_FIXTURES.ACQUIRER_REVERSAL_ID);
    expect(timeoutOrder.status).toBe(DOMAIN_PAYMENT_STATUS.REVERSED);
    expect(timeoutOrder.shouldPublishStatusChangedEvent()).toBe(true);
  });
});
