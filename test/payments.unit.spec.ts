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
import {
  TEST_DATABASE_CONFIG,
  TEST_OBSERVABILITY_FIXTURES,
  TEST_PCI_FIXTURES,
  TEST_SUITE_LABELS,
} from './payments.unit.constants';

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

  it(TEST_SUITE_LABELS.REJECTS_MISSING_DATABASE_URL, () => {
    delete process.env[DATABASE_ENV_KEYS.DATABASE_URL];
    const configService = new ConfigService({});

    expect(() => buildTypeOrmOptionsFromConfig(configService)).toThrow(
      DATABASE_MESSAGES.DATABASE_URL_REQUIRED,
    );
  });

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

describe(TEST_SUITE_LABELS.PCI_SUITE, () => {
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

describe(TEST_SUITE_LABELS.OBSERVABILITY_SUITE, () => {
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

  it(TEST_SUITE_LABELS.HEALTH_THROWS_503_ON_DB_FAILURE, async () => {
    const dataSourceStub = {
      query: jest.fn().mockRejectedValue(new Error(TEST_OBSERVABILITY_FIXTURES.DB_FAILURE_MESSAGE)),
    } as unknown as DataSource;

    const controller = new HealthController(dataSourceStub);

    await expect(controller.check()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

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
