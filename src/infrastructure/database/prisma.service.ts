import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import {
  PRISMA_ADAPTER_CONFIG,
  PRISMA_ENV_KEYS,
  PRISMA_LOG_LEVELS,
  PRISMA_MESSAGES,
  PRISMA_POOL_DEFAULTS,
} from './prisma.constants';

function parsePositiveInt(rawValue: string | number | undefined, fallback: number): number {
  if (typeof rawValue === 'number') {
    return Number.isSafeInteger(rawValue) && rawValue > 0 ? rawValue : fallback;
  }

  if (typeof rawValue === 'string' && rawValue.trim().length > 0) {
    const parsed = Number.parseInt(rawValue.trim(), 10);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
  }

  return fallback;
}

function extractSchemaFromUrl(connectionString: string): string | undefined {
  try {
    const parsedUrl = new URL(connectionString);
    const schema = parsedUrl.searchParams.get(PRISMA_ADAPTER_CONFIG.SCHEMA_QUERY_PARAM)?.trim();
    return schema && schema.length > 0 ? schema : undefined;
  } catch {
    return undefined;
  }
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger: Logger;
  private readonly pool: Pool;

  constructor(@Inject(ConfigService) configService: ConfigService) {
    const connectionString = (
      configService.get<string>(PRISMA_ENV_KEYS.DATABASE_URL) ??
      process.env[PRISMA_ENV_KEYS.DATABASE_URL] ??
      ''
    ).trim();

    if (!connectionString) {
      throw new Error(PRISMA_MESSAGES.DATABASE_URL_REQUIRED);
    }

    const logger = new Logger(PrismaService.name);
    const pool = new Pool({
      connectionString,
      max: parsePositiveInt(
        configService.get<string>(PRISMA_ENV_KEYS.DB_POOL_MAX),
        PRISMA_POOL_DEFAULTS.MAX,
      ),
      idleTimeoutMillis: parsePositiveInt(
        configService.get<string>(PRISMA_ENV_KEYS.DB_POOL_IDLE_TIMEOUT_MS),
        PRISMA_POOL_DEFAULTS.IDLE_TIMEOUT_MS,
      ),
      connectionTimeoutMillis: parsePositiveInt(
        configService.get<string>(PRISMA_ENV_KEYS.DB_POOL_CONNECTION_TIMEOUT_MS),
        PRISMA_POOL_DEFAULTS.CONNECTION_TIMEOUT_MS,
      ),
    });

    const schema = extractSchemaFromUrl(connectionString);
    const adapter = new PrismaPg(pool, {
      ...(schema ? { schema } : {}),
      disposeExternalPool: PRISMA_ADAPTER_CONFIG.DISPOSE_EXTERNAL_POOL,
      onPoolError: (error: Error) => {
        logger.error(`${PRISMA_MESSAGES.POOL_ERROR_PREFIX} ${error.message}`);
      },
      onConnectionError: (error: Error) => {
        logger.error(`${PRISMA_MESSAGES.CONNECTION_ERROR_PREFIX} ${error.message}`);
      },
    });

    const nodeEnv =
      configService.get<string>(PRISMA_ENV_KEYS.NODE_ENV) ?? process.env[PRISMA_ENV_KEYS.NODE_ENV];

    super({
      adapter,
      log:
        nodeEnv === PRISMA_ADAPTER_CONFIG.DEVELOPMENT_ENV
          ? [...PRISMA_LOG_LEVELS.DEVELOPMENT]
          : [...PRISMA_LOG_LEVELS.DEFAULT],
    });

    this.logger = logger;
    this.pool = pool;
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    this.logger.log(PRISMA_MESSAGES.CONNECTED);
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.$disconnect();
    } finally {
      if (!this.pool.ended && !this.pool.ending) {
        await this.pool.end();
      }
    }
    this.logger.log(PRISMA_MESSAGES.DISCONNECTED);
  }
}
