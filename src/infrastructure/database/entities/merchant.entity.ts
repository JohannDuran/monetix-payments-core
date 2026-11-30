import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import {
  DATABASE_COLUMN_LENGTHS,
  DATABASE_COLUMN_TYPES,
  DATABASE_DEFAULTS,
  DATABASE_TABLES,
} from '../database.constants';

@Entity({ name: DATABASE_TABLES.MERCHANTS })
export class MerchantEntity {
  @PrimaryGeneratedColumn(DATABASE_COLUMN_TYPES.UUID)
  id!: string;

  @Column({
    type: DATABASE_COLUMN_TYPES.VARCHAR,
    length: DATABASE_COLUMN_LENGTHS.CODE,
    unique: true,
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
    name: 'is_active',
    type: DATABASE_COLUMN_TYPES.BOOLEAN,
    default: true,
  })
  isActive!: boolean;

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
