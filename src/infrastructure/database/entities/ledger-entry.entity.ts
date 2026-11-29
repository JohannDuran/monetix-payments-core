import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import {
  DATABASE_COLUMN_LENGTHS,
  DATABASE_COLUMN_TYPES,
  DATABASE_DEFAULTS,
  DATABASE_ENUMS,
  DATABASE_TABLES,
  LEDGER_ENTRY_TYPE,
  type LedgerEntryType,
} from '../database.constants';
import { AccountEntity } from './account.entity';
import { bigIntTransformer } from './bigint.transformer';
import { PaymentOrderEntity } from './payment-order.entity';

@Entity({ name: DATABASE_TABLES.LEDGER_ENTRIES })
@Index(['accountId', 'createdAt'])
@Index(['paymentOrderId'])
export class LedgerEntryEntity {
  @PrimaryGeneratedColumn(DATABASE_COLUMN_TYPES.UUID)
  id!: string;

  @Column({ name: 'account_id', type: DATABASE_COLUMN_TYPES.UUID })
  accountId!: string;

  @ManyToOne(() => AccountEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'account_id' })
  account!: AccountEntity;

  @Column({ name: 'payment_order_id', type: DATABASE_COLUMN_TYPES.UUID, nullable: true })
  paymentOrderId!: string | null;

  @ManyToOne(() => PaymentOrderEntity, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'payment_order_id' })
  paymentOrder!: PaymentOrderEntity | null;

  @Column({
    name: 'event_id',
    type: DATABASE_COLUMN_TYPES.VARCHAR,
    length: DATABASE_COLUMN_LENGTHS.EVENT_ID,
    unique: true,
    nullable: true,
  })
  eventId!: string | null;

  @Column({
    name: 'entry_type',
    type: DATABASE_COLUMN_TYPES.ENUM,
    enum: Object.values(LEDGER_ENTRY_TYPE),
    enumName: DATABASE_ENUMS.LEDGER_ENTRY_TYPE,
  })
  entryType!: LedgerEntryType;

  @Column({
    name: 'amount_cents',
    type: DATABASE_COLUMN_TYPES.BIGINT,
    transformer: bigIntTransformer,
  })
  amountCents!: bigint;

  @Column({
    name: 'balance_after_cents',
    type: DATABASE_COLUMN_TYPES.BIGINT,
    transformer: bigIntTransformer,
  })
  balanceAfterCents!: bigint;

  @Column({
    type: DATABASE_COLUMN_TYPES.CHAR,
    length: DATABASE_COLUMN_LENGTHS.CURRENCY,
    default: DATABASE_DEFAULTS.DEFAULT_CURRENCY,
  })
  currency!: string;

  @Column({
    type: DATABASE_COLUMN_TYPES.VARCHAR,
    length: DATABASE_COLUMN_LENGTHS.DESCRIPTION,
    nullable: true,
  })
  description!: string | null;

  @CreateDateColumn({
    name: 'created_at',
    type: DATABASE_COLUMN_TYPES.TIMESTAMPTZ,
  })
  createdAt!: Date;
}
