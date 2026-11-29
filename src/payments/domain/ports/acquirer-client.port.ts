export interface AcquirerChargeRequest {
  paymentId: string;
  merchantId: string;
  amountCents: bigint;
  currency: string;
  reference: string;
  cardToken: string;
}

export type AcquirerChargeOutcome =
  | { outcome: 'APPROVED'; acquirerTxId: string }
  | { outcome: 'DECLINED'; reason: string; acquirerTxId: string | null }
  | { outcome: 'TIMEOUT'; reason: string };

export interface AcquirerReversalRequest {
  paymentId: string;
  merchantId: string;
  reference: string;
  amountCents: bigint;
  currency: string;
}

export interface AcquirerReversalResult {
  reversed: boolean;
  acquirerReversalId: string | null;
  reason?: string;
}

export interface AcquirerClientPort {
  charge(request: AcquirerChargeRequest, timeoutMs: number): Promise<AcquirerChargeOutcome>;
  reverse(request: AcquirerReversalRequest): Promise<AcquirerReversalResult>;
}
