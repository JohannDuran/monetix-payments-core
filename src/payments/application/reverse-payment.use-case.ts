import { DOMAIN_PAYMENT_STATUS } from '../domain/payment.constants';
import type { AcquirerClientPort } from '../domain/ports/acquirer-client.port';
import type { IdempotencyCachePort } from '../domain/ports/idempotency-cache.port';
import type { PaymentEventPublisherPort } from '../domain/ports/payment-event-publisher.port';
import type { PaymentLoggerPort } from '../domain/ports/payment-logger.port';
import type { PaymentRepositoryPort } from '../domain/ports/payment-repository.port';
import {
  PAYMENT_APPLICATION_DEFAULTS,
  PAYMENT_APPLICATION_LOG_MESSAGES,
} from './payment-application.constants';
import {
  type PaymentOrderResponse,
  toPaymentOrderResponse,
  toPaymentStatusChangedEvent,
  toStoredResponseRecord,
} from './payment-response.mapper';

export interface ReversePaymentResult {
  reversed: boolean;
  skipped: boolean;
  payment?: PaymentOrderResponse;
  reason?: string;
}

export class ReversePaymentUseCase {
  constructor(
    private readonly paymentRepository: PaymentRepositoryPort,
    private readonly idempotencyCache: IdempotencyCachePort,
    private readonly acquirerClient: AcquirerClientPort,
    private readonly eventPublisher: PaymentEventPublisherPort,
    private readonly logger: PaymentLoggerPort,
  ) {}

  /**
   * Ejecuta de forma idempotente el reverso agendado de una orden en estado `PENDING_REVERSAL`.
   *
   * @param paymentId - Identificador UUID de la orden de pago a revertir.
   * @returns Resultado indicando si el reverso se aplicó o se omitió por estado previo.
   */
  public async execute(paymentId: string): Promise<ReversePaymentResult> {
    const stored = await this.paymentRepository.findById(paymentId);
    if (!stored || stored.order.status !== DOMAIN_PAYMENT_STATUS.PENDING_REVERSAL) {
      return { reversed: false, skipped: true };
    }

    const { order } = stored;
    const reversal = await this.acquirerClient.reverse({
      paymentId: order.id,
      merchantId: order.merchantId,
      reference: order.reference,
      amountCents: order.money.amountCents,
      currency: order.money.currency,
    });

    if (!reversal.reversed) {
      return {
        reversed: false,
        skipped: false,
        reason: reversal.reason ?? PAYMENT_APPLICATION_DEFAULTS.REVERSAL_REASON_FALLBACK,
      };
    }

    order.markReversed(reversal.acquirerReversalId);
    const updatedResponse = toPaymentOrderResponse(order);
    const storedRecord = toStoredResponseRecord(updatedResponse);

    await this.paymentRepository.saveWithResponse(order, storedRecord);

    try {
      await this.idempotencyCache.set(order.merchantId, order.idempotencyKey, {
        requestHash: order.requestHash,
        responsePayload: storedRecord,
      });
    } catch (error: unknown) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(PAYMENT_APPLICATION_LOG_MESSAGES.CACHE_WRITE_FAILED, {
        merchantId: order.merchantId,
        paymentId: order.id,
        reason,
      });
    }

    await this.eventPublisher.publishStatusChanged(toPaymentStatusChangedEvent(order));

    return {
      reversed: true,
      skipped: false,
      payment: updatedResponse,
    };
  }
}
