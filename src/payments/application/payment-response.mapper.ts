import type { PaymentOrder } from '../domain/payment-order.entity';
import type { DomainPaymentStatus } from '../domain/payment.constants';
import type { PaymentStatusChangedEvent } from '../domain/ports/payment-event-publisher.port';
import { PAYMENT_APPLICATION_EVENTS } from './payment-application.constants';

export interface PaymentOrderResponse {
  id: string;
  merchantId: string;
  reference: string;
  amount: string;
  currency: string;
  status: DomainPaymentStatus;
  acquirerTxId: string | null;
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Convierte una entidad `PaymentOrder` en un payload serializable seguro para HTTP y caché.
 *
 * @param order - Entidad de dominio de la orden de pago.
 * @returns Representación inmutable con `amount` en centavos como cadena entera.
 */
export function toPaymentOrderResponse(order: PaymentOrder): PaymentOrderResponse {
  return {
    id: order.id,
    merchantId: order.merchantId,
    reference: order.reference,
    amount: order.money.amountCents.toString(),
    currency: order.money.currency,
    status: order.status,
    acquirerTxId: order.acquirerTxId,
    failureReason: order.failureReason,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
}

/**
 * Convierte un `PaymentOrderResponse` en diccionario plano apto para almacenamiento JSONB/caché.
 *
 * @param response - Respuesta estructurada del pago.
 * @returns Objeto plano serializable.
 */
export function toStoredResponseRecord(response: PaymentOrderResponse): Record<string, unknown> {
  return { ...response };
}

/**
 * Construye el evento `payment.status-changed` con un `eventId` determinista por `(paymentId, status)`.
 *
 * @param order - Orden de pago cuyo estado es publicable (`APPROVED`, `DECLINED` o `REVERSED`).
 * @param traceId - Identificador de trazabilidad HTTP opcional para propagar a Kafka.
 * @returns Evento listo para publicarse en Kafka.
 */
export function toPaymentStatusChangedEvent(
  order: PaymentOrder,
  traceId?: string,
): PaymentStatusChangedEvent {
  return {
    eventId: `${order.id}${PAYMENT_APPLICATION_EVENTS.EVENT_ID_SEPARATOR}${order.status}`,
    eventType: PAYMENT_APPLICATION_EVENTS.STATUS_CHANGED_TYPE,
    occurredAt: order.updatedAt.toISOString(),
    paymentId: order.id,
    merchantId: order.merchantId,
    reference: order.reference,
    amountCents: order.money.amountCents.toString(),
    currency: order.money.currency,
    status: order.status,
    acquirerTxId: order.acquirerTxId,
    ...(traceId ? { traceId } : {}),
  };
}
