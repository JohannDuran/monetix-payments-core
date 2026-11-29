import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import type {
  CachedIdempotencyRecord,
  IdempotencyCachePort,
} from '../../domain/ports/idempotency-cache.port';
import {
  REDIS_IDEMPOTENCY_DEFAULTS,
  REDIS_IDEMPOTENCY_ENV_KEYS,
  REDIS_IDEMPOTENCY_ERRORS,
  REDIS_IDEMPOTENCY_LOG_MESSAGES,
} from './redis-idempotency.constants';

/**
 * Construye una clave de Redis namespaced por comercio y llave de idempotencia.
 *
 * @param prefix - Prefijo del tipo de registro (`resp` o `lock`).
 * @param merchantId - Identificador UUID del comercio.
 * @param idempotencyKey - Encabezado `Idempotency-Key`.
 * @returns Clave compuesta de Redis.
 */
function buildCompositeKey(prefix: string, merchantId: string, idempotencyKey: string): string {
  return `${prefix}${merchantId}${REDIS_IDEMPOTENCY_DEFAULTS.KEY_SEPARATOR}${idempotencyKey}`;
}

@Injectable()
export class RedisIdempotencyCache implements IdempotencyCachePort, OnModuleDestroy {
  private readonly logger = new Logger(RedisIdempotencyCache.name);
  private readonly client: Redis;

  constructor(@Inject(ConfigService) configService: ConfigService) {
    const redisUrl = (
      configService.get<string>(REDIS_IDEMPOTENCY_ENV_KEYS.REDIS_URL) ??
      process.env[REDIS_IDEMPOTENCY_ENV_KEYS.REDIS_URL] ??
      ''
    ).trim();

    if (!redisUrl) {
      throw new Error(REDIS_IDEMPOTENCY_ERRORS.MISSING_REDIS_URL);
    }

    this.client = new Redis(redisUrl, {
      lazyConnect: REDIS_IDEMPOTENCY_DEFAULTS.LAZY_CONNECT,
      maxRetriesPerRequest: REDIS_IDEMPOTENCY_DEFAULTS.MAX_RETRIES_PER_REQUEST,
      connectTimeout: REDIS_IDEMPOTENCY_DEFAULTS.CONNECT_TIMEOUT_MS,
    });

    this.client.on('error', (error: Error) => {
      this.logger.warn(`${REDIS_IDEMPOTENCY_LOG_MESSAGES.CLIENT_ERROR_PREFIX} ${error.message}`);
    });
  }

  /**
   * Lee una respuesta idempotente cacheada en Redis para `(merchantId, idempotencyKey)`.
   *
   * @param merchantId - Identificador UUID del comercio.
   * @param idempotencyKey - Encabezado `Idempotency-Key`.
   * @returns Registro cacheado o `null` si no existe.
   */
  public async get(
    merchantId: string,
    idempotencyKey: string,
  ): Promise<CachedIdempotencyRecord | null> {
    const raw = await this.client.get(
      buildCompositeKey(REDIS_IDEMPOTENCY_DEFAULTS.CACHE_KEY_PREFIX, merchantId, idempotencyKey),
    );
    if (!raw) {
      return null;
    }

    return JSON.parse(raw) as CachedIdempotencyRecord;
  }

  /**
   * Almacena en Redis la respuesta idempotente con TTL de 24 horas.
   *
   * @param merchantId - Identificador UUID del comercio.
   * @param idempotencyKey - Encabezado `Idempotency-Key`.
   * @param record - Hash del payload y respuesta serializada.
   */
  public async set(
    merchantId: string,
    idempotencyKey: string,
    record: CachedIdempotencyRecord,
  ): Promise<void> {
    const key = buildCompositeKey(
      REDIS_IDEMPOTENCY_DEFAULTS.CACHE_KEY_PREFIX,
      merchantId,
      idempotencyKey,
    );

    await this.client.set(
      key,
      JSON.stringify(record),
      'EX',
      REDIS_IDEMPOTENCY_DEFAULTS.CACHE_TTL_SECONDS,
    );
  }

  /**
   * Adquiere un lock distribuido atómico (`SET NX PX`) para evitar doble cobro concurrente.
   *
   * @param merchantId - Identificador UUID del comercio.
   * @param idempotencyKey - Encabezado `Idempotency-Key`.
   * @returns `true` si el lock fue adquirido por esta instancia.
   */
  public async acquireLock(merchantId: string, idempotencyKey: string): Promise<boolean> {
    const key = buildCompositeKey(
      REDIS_IDEMPOTENCY_DEFAULTS.LOCK_KEY_PREFIX,
      merchantId,
      idempotencyKey,
    );

    const result = await this.client.set(
      key,
      REDIS_IDEMPOTENCY_DEFAULTS.LOCK_VALUE,
      'PX',
      REDIS_IDEMPOTENCY_DEFAULTS.LOCK_TTL_MS,
      'NX',
    );

    return result === REDIS_IDEMPOTENCY_DEFAULTS.OK_RESPONSE;
  }

  /**
   * Libera el lock distribuido al concluir el procesamiento del cobro.
   *
   * @param merchantId - Identificador UUID del comercio.
   * @param idempotencyKey - Encabezado `Idempotency-Key`.
   */
  public async releaseLock(merchantId: string, idempotencyKey: string): Promise<void> {
    const key = buildCompositeKey(
      REDIS_IDEMPOTENCY_DEFAULTS.LOCK_KEY_PREFIX,
      merchantId,
      idempotencyKey,
    );

    await this.client.del(key);
  }

  /**
   * Cierra limpiamente la conexión `ioredis` durante el apagado de la aplicación NestJS.
   */
  public async onModuleDestroy(): Promise<void> {
    try {
      await this.client.quit();
    } catch (error: unknown) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`${REDIS_IDEMPOTENCY_LOG_MESSAGES.CLIENT_ERROR_PREFIX} ${reason}`);
      this.client.disconnect();
    }
    this.logger.log(REDIS_IDEMPOTENCY_LOG_MESSAGES.DISCONNECTED);
  }
}
