import type { ConfigService } from '@nestjs/config';
import type { DataSourceOptions } from 'typeorm';
import {
  DATABASE_DEFAULTS,
  DATABASE_ENV_KEYS,
  DATABASE_LOG_LEVELS,
  DATABASE_MESSAGES,
} from './database.constants';
import { DATABASE_ENTITIES } from './entities';
import { InitialMonetixSchema1732840000000 } from './migrations/1732840000000-InitialMonetixSchema';

export interface DatabaseEnvSource {
  get(key: string): string | undefined;
}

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

export function buildTypeOrmOptions(source: DatabaseEnvSource): DataSourceOptions {
  const url = (
    source.get(DATABASE_ENV_KEYS.DATABASE_URL) ??
    process.env[DATABASE_ENV_KEYS.DATABASE_URL] ??
    ''
  ).trim();

  if (!url) {
    throw new Error(DATABASE_MESSAGES.DATABASE_URL_REQUIRED);
  }

  const nodeEnv = source.get(DATABASE_ENV_KEYS.NODE_ENV) ?? process.env[DATABASE_ENV_KEYS.NODE_ENV];

  return {
    type: DATABASE_DEFAULTS.TYPE,
    url,
    entities: [...DATABASE_ENTITIES],
    migrations: [InitialMonetixSchema1732840000000],
    migrationsTableName: DATABASE_DEFAULTS.MIGRATIONS_TABLE_NAME,
    synchronize: DATABASE_DEFAULTS.SYNCHRONIZE,
    migrationsRun: DATABASE_DEFAULTS.MIGRATIONS_RUN,
    logging:
      nodeEnv === DATABASE_DEFAULTS.DEVELOPMENT_ENV
        ? [...DATABASE_LOG_LEVELS.DEVELOPMENT]
        : [...DATABASE_LOG_LEVELS.DEFAULT],
    extra: {
      max: parsePositiveInt(source.get(DATABASE_ENV_KEYS.DB_POOL_MAX), DATABASE_DEFAULTS.POOL_MAX),
      idleTimeoutMillis: parsePositiveInt(
        source.get(DATABASE_ENV_KEYS.DB_POOL_IDLE_TIMEOUT_MS),
        DATABASE_DEFAULTS.IDLE_TIMEOUT_MS,
      ),
      connectionTimeoutMillis: parsePositiveInt(
        source.get(DATABASE_ENV_KEYS.DB_POOL_CONNECTION_TIMEOUT_MS),
        DATABASE_DEFAULTS.CONNECTION_TIMEOUT_MS,
      ),
    },
  };
}

export function buildTypeOrmOptionsFromConfig(configService: ConfigService): DataSourceOptions {
  return buildTypeOrmOptions({
    get: (key: string) => configService.get<string>(key),
  });
}

export function buildTypeOrmOptionsFromEnv(): DataSourceOptions {
  return buildTypeOrmOptions({
    get: (key: string) => process.env[key],
  });
}
