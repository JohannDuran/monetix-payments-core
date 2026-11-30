import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialMonetixSchema1732840000000 implements MigrationInterface {
  name = 'InitialMonetixSchema1732840000000';

  /**
   * Crea los enums, tablas, índices únicos de idempotencia y llaves foráneas del esquema inicial de Monetix.
   *
   * @param queryRunner - Ejecutor transaccional de queries de TypeORM.
   */
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "payment_status_enum" AS ENUM (
        'PENDING',
        'APPROVED',
        'DECLINED',
        'PENDING_REVERSAL',
        'REVERSED'
      )
    `);

    await queryRunner.query(`
      CREATE TYPE "ledger_entry_type_enum" AS ENUM (
        'CREDIT',
        'DEBIT'
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "merchants" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "code" VARCHAR(64) NOT NULL,
        "name" VARCHAR(160) NOT NULL,
        "currency" CHAR(3) NOT NULL DEFAULT 'MXN',
        "is_active" BOOLEAN NOT NULL DEFAULT true,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_merchants_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_merchants_code" UNIQUE ("code")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "accounts" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "merchant_id" UUID NOT NULL,
        "code" VARCHAR(64) NOT NULL,
        "name" VARCHAR(160) NOT NULL,
        "currency" CHAR(3) NOT NULL DEFAULT 'MXN',
        "available_cents" BIGINT NOT NULL DEFAULT 0,
        "pending_cents" BIGINT NOT NULL DEFAULT 0,
        "version" INTEGER NOT NULL DEFAULT 1,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_accounts_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_accounts_merchant_code" UNIQUE ("merchant_id", "code"),
        CONSTRAINT "FK_accounts_merchant_id" FOREIGN KEY ("merchant_id")
          REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE
      )
    `);

    await queryRunner.query(
      'CREATE INDEX "IDX_accounts_merchant_id" ON "accounts" ("merchant_id")',
    );

    await queryRunner.query(`
      CREATE TABLE "payment_orders" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "merchant_id" UUID NOT NULL,
        "idempotency_key" VARCHAR(128) NOT NULL,
        "request_hash" VARCHAR(64) NOT NULL,
        "reference" VARCHAR(128) NOT NULL,
        "amount_cents" BIGINT NOT NULL,
        "currency" CHAR(3) NOT NULL DEFAULT 'MXN',
        "card_token" VARCHAR(128) NOT NULL,
        "status" "payment_status_enum" NOT NULL DEFAULT 'PENDING',
        "acquirer_tx_id" VARCHAR(160),
        "failure_reason" VARCHAR(255),
        "response_payload" JSONB,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_payment_orders_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_payment_orders_merchant_idempotency" UNIQUE ("merchant_id", "idempotency_key"),
        CONSTRAINT "FK_payment_orders_merchant_id" FOREIGN KEY ("merchant_id")
          REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_payment_orders_merchant_status_created"
        ON "payment_orders" ("merchant_id", "status", "created_at")
    `);

    await queryRunner.query(
      'CREATE INDEX "IDX_payment_orders_reference" ON "payment_orders" ("reference")',
    );

    await queryRunner.query(`
      CREATE TABLE "ledger_entries" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "account_id" UUID NOT NULL,
        "payment_order_id" UUID,
        "event_id" VARCHAR(160),
        "entry_type" "ledger_entry_type_enum" NOT NULL,
        "amount_cents" BIGINT NOT NULL,
        "balance_after_cents" BIGINT NOT NULL,
        "currency" CHAR(3) NOT NULL DEFAULT 'MXN',
        "description" VARCHAR(255),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ledger_entries_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_ledger_entries_event_id" UNIQUE ("event_id"),
        CONSTRAINT "FK_ledger_entries_account_id" FOREIGN KEY ("account_id")
          REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
        CONSTRAINT "FK_ledger_entries_payment_order_id" FOREIGN KEY ("payment_order_id")
          REFERENCES "payment_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_ledger_entries_account_created"
        ON "ledger_entries" ("account_id", "created_at")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_ledger_entries_payment_order_id"
        ON "ledger_entries" ("payment_order_id")
    `);

    await queryRunner.query(`
      CREATE TABLE "processed_events" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "event_id" VARCHAR(160) NOT NULL,
        "topic" VARCHAR(120) NOT NULL,
        "consumer_group" VARCHAR(120) NOT NULL,
        "processed_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_processed_events_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_processed_events_event_id" UNIQUE ("event_id")
      )
    `);
  }

  /**
   * Revierte por completo las tablas, índices y enums creados en la migración inicial.
   *
   * @param queryRunner - Ejecutor transaccional de queries de TypeORM.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "processed_events"');
    await queryRunner.query('DROP INDEX "IDX_ledger_entries_payment_order_id"');
    await queryRunner.query('DROP INDEX "IDX_ledger_entries_account_created"');
    await queryRunner.query('DROP TABLE "ledger_entries"');
    await queryRunner.query('DROP INDEX "IDX_payment_orders_reference"');
    await queryRunner.query('DROP INDEX "IDX_payment_orders_merchant_status_created"');
    await queryRunner.query('DROP TABLE "payment_orders"');
    await queryRunner.query('DROP INDEX "IDX_accounts_merchant_id"');
    await queryRunner.query('DROP TABLE "accounts"');
    await queryRunner.query('DROP TABLE "merchants"');
    await queryRunner.query('DROP TYPE "ledger_entry_type_enum"');
    await queryRunner.query('DROP TYPE "payment_status_enum"');
  }
}
