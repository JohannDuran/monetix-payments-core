import type { DomainPaymentStatus } from '../payment.constants';

export interface PaymentStatusChangedEvent {
  eventId: string;
  eventType: string;
  occurredAt: string;
  paymentId: string;
  merchantId: string;
  reference: string;
  amountCents: string;
  currency: string;
  status: DomainPaymentStatus;
  acquirerTxId: string | null;
  traceId?: string;
}

export interface PaymentEventPublisherPort {
  publishStatusChanged(event: PaymentStatusChangedEvent): Promise<void>;
}
