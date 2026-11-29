import * as crypto from 'node:crypto';
import { CardToken } from '../domain/card-token.value-object';
import { Money } from '../domain/money.value-object';
import { PaymentOrder } from '../domain/payment-order.entity';
import { DOMAIN_PAYMENT_STATUS, PAYMENT_ACQUIRER_RULES } from '../domain/payment.constants';
import {
  IdempotencyConflictError,
  MerchantNotFoundError,
  PaymentInProgressError,
} from '../domain/payment.errors';
import type { AcquirerClientPort } from '../domain/ports/acquirer-client.port';
import type { IdempotencyCachePort } from '../domain/ports/idempotency-cache.port';
import type { PaymentEventPublisherPort } from '../domain/ports/payment-event-publisher.port';
import type { PaymentLoggerPort } from '../domain/ports/payment-logger.port';
import type {
  PaymentRepositoryPort,
  StoredPaymentRecord,
} from '../domain/ports/payment-repository.port';
import type { ReversalSchedulerPort } from '../domain/ports/reversal-scheduler.port';
import { computePaymentRequestHash } from '../domain/request-hash';
import { PAYMENT_APPLICATION_LOG_MESSAGES } from './payment-application.constants';
import {
  type PaymentOrderResponse,
  toPaymentOrderResponse,
  toPaymentStatusChangedEvent,
  toStoredResponseRecord,
} from './payment-response.mapper';

export interface CreatePaymentCommand {
  merchantId: string;
  idempotencyKey: string;
  amountCents: bigint;
  currency: string;
  reference: string;
  cardToken: string;
  traceId?: string;
}

export interface CreatePaymentResult {
  payment: PaymentOrderResponse;
  replayed: boolean;
}

export class CreatePaymentUseCase {
  constructor(
    private readonly paymentRepository: PaymentRepositoryPort,
    private readonly idempotencyCache: IdempotencyCachePort,
    private readonly acquirerClient: AcquirerClientPort,
    private readonly eventPublisher: PaymentEventPublisherPort,
    private readonly reversalScheduler: ReversalSchedulerPort,
    private readonly logger: PaymentLoggerPort,
  ) {}

  /**
   * Procesa un cobro de forma idempotente aplicando timeout de 5s en adquirente y eventos Kafka.
   *
   * @param command - Datos de entrada validados del cobro y encabezado `Idempotency-Key`.
   * @returns Respuesta del pago e indicador de si fue reproducida por idempotencia.
   */
  public async execute(command: CreatePaymentCommand): Promise<CreatePaymentResult> {
    const money = Money.create(command.amountCents, command.currency);
    const cardToken = CardToken.create(command.cardToken);
    const merchantId = command.merchantId.trim();
    const idempotencyKey = command.idempotencyKey.trim();
    const reference = command.reference.trim();

    const requestHash = computePaymentRequestHash({
      merchantId,
      amountCents: money.amountCents,
      currency: money.currency,
      reference,
      cardToken: cardToken.value,
    });

    const cachedReplay = await this.tryReadCacheReplay(merchantId, idempotencyKey, requestHash);
    if (cachedReplay) {
      return { payment: cachedReplay, replayed: true };
    }

    const dbReplay = await this.tryReadDatabaseReplay(merchantId, idempotencyKey, requestHash);
    if (dbReplay) {
      return { payment: dbReplay, replayed: true };
    }

    const lockAcquired = await this.tryAcquireLock(merchantId, idempotencyKey);
    if (!lockAcquired) {
      const concurrentReplay = await this.tryReadDatabaseReplay(
        merchantId,
        idempotencyKey,
        requestHash,
      );
      if (concurrentReplay) {
        return { payment: concurrentReplay, replayed: true };
      }
      throw new PaymentInProgressError();
    }

    try {
      const replayInsideLock = await this.tryReadDatabaseReplay(
        merchantId,
        idempotencyKey,
        requestHash,
      );
      if (replayInsideLock) {
        return { payment: replayInsideLock, replayed: true };
      }

      const merchantActive = await this.paymentRepository.merchantExistsAndIsActive(merchantId);
      if (!merchantActive) {
        throw new MerchantNotFoundError();
      }

      const order = PaymentOrder.create({
        id: crypto.randomUUID(),
        merchantId,
        idempotencyKey,
        requestHash,
        reference,
        amountCents: money.amountCents,
        currency: money.currency,
        cardToken: cardToken.value,
      });

      await this.paymentRepository.createPending(order);

      const acquirerOutcome = await this.acquirerClient.charge(
        {
          paymentId: order.id,
          merchantId: order.merchantId,
          amountCents: order.money.amountCents,
          currency: order.money.currency,
          reference: order.reference,
          cardToken: order.cardToken.value,
        },
        PAYMENT_ACQUIRER_RULES.TIMEOUT_MS,
      );

      if (acquirerOutcome.outcome === 'APPROVED') {
        order.approve(acquirerOutcome.acquirerTxId);
      } else if (acquirerOutcome.outcome === 'DECLINED') {
        order.decline(acquirerOutcome.reason, acquirerOutcome.acquirerTxId);
      } else {
        order.markPendingReversal(acquirerOutcome.reason);
      }

      const paymentResponse = toPaymentOrderResponse(order);
      const storedRecord = toStoredResponseRecord(paymentResponse);

      await this.paymentRepository.saveWithResponse(order, storedRecord);
      await this.tryWriteCache(merchantId, idempotencyKey, requestHash, storedRecord);

      if (order.shouldPublishStatusChangedEvent()) {
        await this.eventPublisher.publishStatusChanged(
          toPaymentStatusChangedEvent(order, command.traceId),
        );
      } else if (order.status === DOMAIN_PAYMENT_STATUS.PENDING_REVERSAL) {
        this.reversalScheduler.scheduleReversal(order.id);
      }

      return { payment: paymentResponse, replayed: false };
    } finally {
      await this.tryReleaseLock(merchantId, idempotencyKey);
    }
  }

  /**
   * Extrae un mensaje seguro de error para telemetría de degradación.
   *
   * @param error - Excepción capturada.
   * @returns Mensaje plano de la excepción.
   */
  private extractErrorReason(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  /**
   * Consulta la caché de idempotencia registrando cualquier fallo de Redis antes del fallback a PostgreSQL.
   *
   * @param merchantId - Identificador del comercio.
   * @param idempotencyKey - Llave de idempotencia del encabezado HTTP.
   * @param requestHash - Hash SHA-256 canónico del cuerpo actual.
   * @returns Respuesta original cacheada o `null` si no existe o Redis falló.
   */
  private async tryReadCacheReplay(
    merchantId: string,
    idempotencyKey: string,
    requestHash: string,
  ): Promise<PaymentOrderResponse | null> {
    try {
      const cached = await this.idempotencyCache.get(merchantId, idempotencyKey);
      if (!cached) {
        return null;
      }

      if (cached.requestHash !== requestHash) {
        throw new IdempotencyConflictError();
      }

      return cached.responsePayload as unknown as PaymentOrderResponse;
    } catch (error: unknown) {
      if (error instanceof IdempotencyConflictError) {
        throw error;
      }

      this.logger.warn(PAYMENT_APPLICATION_LOG_MESSAGES.CACHE_READ_FAILED, {
        merchantId,
        reason: this.extractErrorReason(error),
      });
      return null;
    }
  }

  /**
   * Consulta PostgreSQL como fuente de verdad duradera para idempotencia y repobla caché.
   *
   * @param merchantId - Identificador del comercio.
   * @param idempotencyKey - Llave de idempotencia del encabezado HTTP.
   * @param requestHash - Hash SHA-256 canónico del cuerpo actual.
   * @returns Respuesta original persistida o `null` si es un pago nuevo.
   */
  private async tryReadDatabaseReplay(
    merchantId: string,
    idempotencyKey: string,
    requestHash: string,
  ): Promise<PaymentOrderResponse | null> {
    const existing = await this.paymentRepository.findByMerchantAndIdempotencyKey(
      merchantId,
      idempotencyKey,
    );
    if (!existing) {
      return null;
    }

    return this.resolveStoredReplay(existing, requestHash);
  }

  /**
   * Valida hash y estado de un registro existente en base de datos para resolver replay o conflicto 422.
   *
   * @param existing - Registro recuperado de PostgreSQL.
   * @param requestHash - Hash SHA-256 del cuerpo entrante.
   * @returns Respuesta original cuando coincide el cuerpo.
   */
  private async resolveStoredReplay(
    existing: StoredPaymentRecord,
    requestHash: string,
  ): Promise<PaymentOrderResponse> {
    if (existing.order.requestHash !== requestHash) {
      throw new IdempotencyConflictError();
    }

    if (existing.order.status === DOMAIN_PAYMENT_STATUS.PENDING && !existing.responsePayload) {
      throw new PaymentInProgressError();
    }

    const response =
      (existing.responsePayload as unknown as PaymentOrderResponse | null) ??
      toPaymentOrderResponse(existing.order);

    await this.tryWriteCache(
      existing.order.merchantId,
      existing.order.idempotencyKey,
      existing.order.requestHash,
      toStoredResponseRecord(response),
    );

    return response;
  }

  /**
   * Intenta adquirir un lock distribuido en Redis registrando degradación si Redis no responde.
   *
   * @param merchantId - Identificador del comercio.
   * @param idempotencyKey - Llave de idempotencia.
   * @returns `true` si se adquirió el lock o si Redis está no disponible.
   */
  private async tryAcquireLock(merchantId: string, idempotencyKey: string): Promise<boolean> {
    try {
      return await this.idempotencyCache.acquireLock(merchantId, idempotencyKey);
    } catch (error: unknown) {
      this.logger.warn(PAYMENT_APPLICATION_LOG_MESSAGES.LOCK_ACQUIRE_FAILED, {
        merchantId,
        reason: this.extractErrorReason(error),
      });
      return true;
    }
  }

  /**
   * Libera el lock distribuido en Redis registrando cualquier error sin ocultar la respuesta persistida.
   *
   * @param merchantId - Identificador del comercio.
   * @param idempotencyKey - Llave de idempotencia.
   */
  private async tryReleaseLock(merchantId: string, idempotencyKey: string): Promise<void> {
    try {
      await this.idempotencyCache.releaseLock(merchantId, idempotencyKey);
    } catch (error: unknown) {
      this.logger.warn(PAYMENT_APPLICATION_LOG_MESSAGES.LOCK_RELEASE_FAILED, {
        merchantId,
        reason: this.extractErrorReason(error),
      });
    }
  }

  /**
   * Almacena el resultado idempotente en Redis registrando fallos de caché sin abortar la transacción.
   *
   * @param merchantId - Identificador del comercio.
   * @param idempotencyKey - Llave de idempotencia.
   * @param requestHash - Hash SHA-256 canónico.
   * @param responsePayload - Respuesta serializada a cachear.
   */
  private async tryWriteCache(
    merchantId: string,
    idempotencyKey: string,
    requestHash: string,
    responsePayload: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.idempotencyCache.set(merchantId, idempotencyKey, {
        requestHash,
        responsePayload,
      });
    } catch (error: unknown) {
      this.logger.warn(PAYMENT_APPLICATION_LOG_MESSAGES.CACHE_WRITE_FAILED, {
        merchantId,
        reason: this.extractErrorReason(error),
      });
    }
  }
}
