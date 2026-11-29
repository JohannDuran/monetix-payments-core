import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import {
  DATABASE_COLUMN_LENGTHS,
  DATABASE_COLUMN_TYPES,
  DATABASE_TABLES,
} from '../database.constants';

@Entity({ name: DATABASE_TABLES.PROCESSED_EVENTS })
export class ProcessedEventEntity {
  @PrimaryGeneratedColumn(DATABASE_COLUMN_TYPES.UUID)
  id!: string;

  @Column({
    name: 'event_id',
    type: DATABASE_COLUMN_TYPES.VARCHAR,
    length: DATABASE_COLUMN_LENGTHS.EVENT_ID,
    unique: true,
  })
  eventId!: string;

  @Column({
    type: DATABASE_COLUMN_TYPES.VARCHAR,
    length: DATABASE_COLUMN_LENGTHS.TOPIC,
  })
  topic!: string;

  @Column({
    name: 'consumer_group',
    type: DATABASE_COLUMN_TYPES.VARCHAR,
    length: DATABASE_COLUMN_LENGTHS.CONSUMER_GROUP,
  })
  consumerGroup!: string;

  @CreateDateColumn({
    name: 'processed_at',
    type: DATABASE_COLUMN_TYPES.TIMESTAMPTZ,
  })
  processedAt!: Date;
}
