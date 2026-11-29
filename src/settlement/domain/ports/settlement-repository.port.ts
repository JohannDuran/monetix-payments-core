export interface CreditMerchantAccountInput {
  eventId: string;
  paymentId: string;
  merchantId: string;
  currency: string;
  amountCents: bigint;
  reference: string;
}

export interface CreditMerchantAccountResult {
  credited: boolean;
  alreadyProcessed: boolean;
  accountId: string | null;
  newAvailableCents: bigint | null;
}

export interface MerchantAccountBalance {
  accountId: string;
  merchantId: string;
  code: string;
  name: string;
  currency: string;
  availableCents: bigint;
  pendingCents: bigint;
  updatedAt: Date;
}

export interface SettlementRepositoryPort {
  creditMerchantAccountAtomically(
    input: CreditMerchantAccountInput,
  ): Promise<CreditMerchantAccountResult>;
  findMerchantBalances(merchantId: string): Promise<MerchantAccountBalance[]>;
}
