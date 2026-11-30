import { AccountEntity } from './account.entity';
import { LedgerEntryEntity } from './ledger-entry.entity';
import { MerchantEntity } from './merchant.entity';
import { PaymentOrderEntity } from './payment-order.entity';
import { ProcessedEventEntity } from './processed-event.entity';

export const DATABASE_ENTITIES = [
  MerchantEntity,
  AccountEntity,
  PaymentOrderEntity,
  LedgerEntryEntity,
  ProcessedEventEntity,
] as const;

export {
  AccountEntity,
  LedgerEntryEntity,
  MerchantEntity,
  PaymentOrderEntity,
  ProcessedEventEntity,
};
