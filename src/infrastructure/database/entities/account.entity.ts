import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import {
  DATABASE_COLUMN_LENGTHS,
  DATABASE_COLUMN_TYPES,
  DATABASE_DEFAULTS,
  DATABASE_TABLES,
} from '../database.constants';
import { bigIntTransformer } from './bigint.transformer';
import { MerchantEntity } from './merchant.entity';

@Entity({ name: DATABASE_TABLES.ACCOUNTS })
@Index(['merchantId', 'code'], { unique: true })
@Index(['merchantId'])
export class AccountEntity {
  @PrimaryGeneratedColumn(DATABASE_COLUMN_TYPES.UUID)
  id!: string;

  @Column({ name: 'merchant_id', type: DATABASE_COLUMN_TYPES.UUID })
  merchantId!: string;

  @ManyToOne(() => MerchantEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'merchant_id' })
  merchant!: MerchantEntity;

  @Column({
    type: DATABASE_COLUMN_TYPES.VARCHAR,
    length: DATABASE_COLUMN_LENGTHS.CODE,
  })
  code!: string;

  @Column({
    type: DATABASE_COLUMN_TYPES.VARCHAR,
    length: DATABASE_COLUMN_LENGTHS.NAME,
  })
  name!: string;

  @Column({
    type: DATABASE_COLUMN_TYPES.CHAR,
    length: DATABASE_COLUMN_LENGTHS.CURRENCY,
    default: DATABASE_DEFAULTS.DEFAULT_CURRENCY,
  })
  currency!: string;

  @Column({
    name: 'available_cents',
    type: DATABASE_COLUMN_TYPES.BIGINT,
    default: DATABASE_DEFAULTS.DEFAULT_BALANCE_CENTS,
    transformer: bigIntTransformer,
  })
  availableCents!: bigint;

  @Column({
    name: 'pending_cents',
    type: DATABASE_COLUMN_TYPES.BIGINT,
    default: DATABASE_DEFAULTS.DEFAULT_BALANCE_CENTS,
    transformer: bigIntTransformer,
  })
  pendingCents!: bigint;

  @VersionColumn()
  version!: number;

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
