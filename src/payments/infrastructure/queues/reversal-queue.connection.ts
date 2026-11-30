import type { ConfigService } from '@nestjs/config';
import type { ConnectionOptions } from 'bullmq';
import {
  REVERSAL_QUEUE_CONFIG,
  REVERSAL_QUEUE_ENV_KEYS,
  REVERSAL_QUEUE_ERRORS,
} from './reversal-queue.constants';

/**
 * Construye opciones de conexión Redis para BullMQ (`maxRetriesPerRequest: null`) exigiendo `REDIS_URL`.
 *
 * @param configService - Servicio de configuración de NestJS.
 * @returns Opciones `ConnectionOptions` validadas para `Queue` y `Worker`.
 */
export function buildBullMqConnectionOptions(configService: ConfigService): ConnectionOptions {
  const rawUrl = (
    configService.get<string>(REVERSAL_QUEUE_ENV_KEYS.REDIS_URL) ??
    process.env[REVERSAL_QUEUE_ENV_KEYS.REDIS_URL] ??
    ''
  ).trim();

  if (!rawUrl) {
    throw new Error(REVERSAL_QUEUE_ERRORS.MISSING_REDIS_URL);
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(REVERSAL_QUEUE_ERRORS.INVALID_REDIS_URL);
  }

  if (!parsed.hostname) {
    throw new Error(REVERSAL_QUEUE_ERRORS.INVALID_REDIS_URL);
  }

  const port =
    parsed.port.length > 0
      ? Number.parseInt(parsed.port, 10)
      : REVERSAL_QUEUE_CONFIG.DEFAULT_REDIS_PORT;

  if (!Number.isSafeInteger(port) || port <= 0) {
    throw new Error(REVERSAL_QUEUE_ERRORS.INVALID_REDIS_URL);
  }

  return {
    host: parsed.hostname,
    port,
    ...(parsed.password ? { password: decodeURIComponent(parsed.password) } : {}),
    maxRetriesPerRequest: null,
  };
}

/**
 * Resuelve el nombre de la cola de reversos desde `REVERSAL_QUEUE_NAME` fallando rápido si falta.
 *
 * @param configService - Servicio de configuración de NestJS.
 * @returns Nombre de cola configurado en variables de entorno.
 */
export function resolveReversalQueueName(configService: ConfigService): string {
  const queueName = (
    configService.get<string>(REVERSAL_QUEUE_ENV_KEYS.REVERSAL_QUEUE_NAME) ??
    process.env[REVERSAL_QUEUE_ENV_KEYS.REVERSAL_QUEUE_NAME] ??
    ''
  ).trim();

  if (!queueName) {
    throw new Error(REVERSAL_QUEUE_ERRORS.MISSING_QUEUE_NAME);
  }

  return queueName;
}
