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

/**
 * Parsea un entero positivo seguro desde una variable de configuración o devuelve el respaldo.
 *
 * @param rawValue - Valor crudo de entorno.
 * @param fallback - Valor por defecto cuando la entrada es inválida o ausente.
 * @returns Entero positivo seguro.
 */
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

/**
 * Construye las opciones de `DataSource` de TypeORM con pool `pg`, `synchronize: false` y logs PCI-safe.
 *
 * @param source - Proveedor abstracto de variables de entorno.
 * @returns Configuración completa `DataSourceOptions` para PostgreSQL.
 */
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

/**
 * Construye las opciones de TypeORM leyendo las variables desde `ConfigService` de NestJS.
 *
 * @param configService - Servicio de configuración inyectado por NestJS.
 * @returns Configuración `DataSourceOptions` para `TypeOrmModule`.
 */
export function buildTypeOrmOptionsFromConfig(configService: ConfigService): DataSourceOptions {
  return buildTypeOrmOptions({
    get: (key: string) => configService.get<string>(key),
  });
}

/**
 * Construye las opciones de TypeORM leyendo directamente desde `process.env` para el CLI de migraciones.
 *
 * @returns Configuración `DataSourceOptions` para `AppDataSource`.
 */
export function buildTypeOrmOptionsFromEnv(): DataSourceOptions {
  return buildTypeOrmOptions({
    get: (key: string) => process.env[key],
  });
}
