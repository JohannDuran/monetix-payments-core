import type { PaymentOrder } from '../payment-order.entity';

export interface StoredPaymentRecord {
  order: PaymentOrder;
  responsePayload: Record<string, unknown> | null;
}

export interface PaymentRepositoryPort {
  merchantExistsAndIsActive(merchantId: string): Promise<boolean>;
  findById(paymentId: string): Promise<StoredPaymentRecord | null>;
  findByMerchantAndIdempotencyKey(
    merchantId: string,
    idempotencyKey: string,
  ): Promise<StoredPaymentRecord | null>;
  createPending(order: PaymentOrder): Promise<void>;
  saveWithResponse(order: PaymentOrder, responsePayload: Record<string, unknown>): Promise<void>;
}
