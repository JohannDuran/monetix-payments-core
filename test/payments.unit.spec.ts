import { ConfigService } from '@nestjs/config';
import { PRISMA_ENV_KEYS, PRISMA_MESSAGES } from '../src/infrastructure/database/prisma.constants';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { TEST_PRISMA_CONFIG, TEST_SUITE_LABELS } from './payments.unit.constants';

describe(TEST_SUITE_LABELS.SUITE_NAME, () => {
  const originalDatabaseUrl = process.env[PRISMA_ENV_KEYS.DATABASE_URL];

  afterEach(() => {
    if (originalDatabaseUrl === undefined) {
      delete process.env[PRISMA_ENV_KEYS.DATABASE_URL];
    } else {
      process.env[PRISMA_ENV_KEYS.DATABASE_URL] = originalDatabaseUrl;
    }
    jest.restoreAllMocks();
  });

  it(TEST_SUITE_LABELS.REJECTS_MISSING_DATABASE_URL, () => {
    delete process.env[PRISMA_ENV_KEYS.DATABASE_URL];
    const configService = new ConfigService({});

    expect(() => new PrismaService(configService)).toThrow(PRISMA_MESSAGES.DATABASE_URL_REQUIRED);
  });

  it(TEST_SUITE_LABELS.INITIALIZES_AND_CLOSES_CLEANLY, async () => {
    const configService = new ConfigService({
      [PRISMA_ENV_KEYS.DATABASE_URL]: TEST_PRISMA_CONFIG.VALID_DATABASE_URL,
      [PRISMA_ENV_KEYS.DB_POOL_MAX]: TEST_PRISMA_CONFIG.POOL_MAX_OVERRIDE,
      [PRISMA_ENV_KEYS.DB_POOL_IDLE_TIMEOUT_MS]: TEST_PRISMA_CONFIG.IDLE_TIMEOUT_OVERRIDE,
      [PRISMA_ENV_KEYS.DB_POOL_CONNECTION_TIMEOUT_MS]:
        TEST_PRISMA_CONFIG.CONNECTION_TIMEOUT_OVERRIDE,
      [PRISMA_ENV_KEYS.NODE_ENV]: TEST_PRISMA_CONFIG.DEVELOPMENT_ENV,
    });

    const service = new PrismaService(configService);
    const disconnectSpy = jest.spyOn(service, '$disconnect').mockResolvedValue();

    await service.onModuleDestroy();

    expect(disconnectSpy).toHaveBeenCalledTimes(1);
  });

  it(TEST_SUITE_LABELS.CLOSES_POOL_ON_DISCONNECT_ERROR, async () => {
    const configService = new ConfigService({
      [PRISMA_ENV_KEYS.DATABASE_URL]: TEST_PRISMA_CONFIG.VALID_DATABASE_URL,
      [PRISMA_ENV_KEYS.NODE_ENV]: TEST_PRISMA_CONFIG.PRODUCTION_ENV,
    });

    const service = new PrismaService(configService);
    jest
      .spyOn(service, '$disconnect')
      .mockRejectedValue(new Error(TEST_PRISMA_CONFIG.DISCONNECT_FAILURE_MESSAGE));

    await expect(service.onModuleDestroy()).rejects.toThrow(
      TEST_PRISMA_CONFIG.DISCONNECT_FAILURE_MESSAGE,
    );
  });
});
