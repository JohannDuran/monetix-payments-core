import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import {
  DATABASE_COLUMN_LENGTHS,
  DATABASE_COLUMN_TYPES,
  DATABASE_DEFAULTS,
  DATABASE_ENUMS,
  DATABASE_TABLES,
  PAYMENT_STATUS,
  type PaymentStatus,
} from '../database.constants';
import { bigIntTransformer } from './bigint.transformer';
import { MerchantEntity } from './merchant.entity';

@Entity({ name: DATABASE_TABLES.PAYMENT_ORDERS })
@Index(['merchantId', 'idempotencyKey'], { unique: true })
@Index(['merchantId', 'status', 'createdAt'])
@Index(['reference'])
export class PaymentOrderEntity {
  @PrimaryGeneratedColumn(DATABASE_COLUMN_TYPES.UUID)
  id!: string;

  @Column({ name: 'merchant_id', type: DATABASE_COLUMN_TYPES.UUID })
  merchantId!: string;

  @ManyToOne(() => MerchantEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'merchant_id' })
  merchant!: MerchantEntity;

  @Column({
    name: 'idempotency_key',
    type: DATABASE_COLUMN_TYPES.VARCHAR,
    length: DATABASE_COLUMN_LENGTHS.IDEMPOTENCY_KEY,
  })
  idempotencyKey!: string;

  @Column({
    name: 'request_hash',
    type: DATABASE_COLUMN_TYPES.VARCHAR,
    length: DATABASE_COLUMN_LENGTHS.REQUEST_HASH,
  })
  requestHash!: string;

  @Column({
    type: DATABASE_COLUMN_TYPES.VARCHAR,
    length: DATABASE_COLUMN_LENGTHS.REFERENCE,
  })
  reference!: string;

  @Column({
    name: 'amount_cents',
    type: DATABASE_COLUMN_TYPES.BIGINT,
    transformer: bigIntTransformer,
  })
  amountCents!: bigint;

  @Column({
    type: DATABASE_COLUMN_TYPES.CHAR,
    length: DATABASE_COLUMN_LENGTHS.CURRENCY,
    default: DATABASE_DEFAULTS.DEFAULT_CURRENCY,
  })
  currency!: string;

  @Column({
    name: 'card_token',
    type: DATABASE_COLUMN_TYPES.VARCHAR,
    length: DATABASE_COLUMN_LENGTHS.CARD_TOKEN,
  })
  cardToken!: string;

  @Column({
    type: DATABASE_COLUMN_TYPES.ENUM,
    enum: Object.values(PAYMENT_STATUS),
    enumName: DATABASE_ENUMS.PAYMENT_STATUS_TYPE,
    default: PAYMENT_STATUS.PENDING,
  })
  status!: PaymentStatus;

  @Column({
    name: 'acquirer_tx_id',
    type: DATABASE_COLUMN_TYPES.VARCHAR,
    length: DATABASE_COLUMN_LENGTHS.ACQUIRER_TX_ID,
    nullable: true,
  })
  acquirerTxId!: string | null;

  @Column({
    name: 'failure_reason',
    type: DATABASE_COLUMN_TYPES.VARCHAR,
    length: DATABASE_COLUMN_LENGTHS.FAILURE_REASON,
    nullable: true,
  })
  failureReason!: string | null;

  @Column({
    name: 'response_payload',
    type: DATABASE_COLUMN_TYPES.JSONB,
    nullable: true,
  })
  responsePayload!: Record<string, unknown> | null;

  @CreateDateColumn({
    name: 'created_at',
    type: DATABASE_COLUMN_TYPES.TIMESTAMPTZ,
  })
  createdAt!: Date;

  @UpdateDateColumn({
    name: 'updated_at',
    type: DATABASE_COLUMN_TYPES.TIMESTAMPTZ,
  })
  updatedAt!: Date;
}
