import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { LEDGER_ENTRY_TYPE } from '../../../infrastructure/database/database.constants';
import { AccountEntity } from '../../../infrastructure/database/entities/account.entity';
import { LedgerEntryEntity } from '../../../infrastructure/database/entities/ledger-entry.entity';
import { ProcessedEventEntity } from '../../../infrastructure/database/entities/processed-event.entity';
import type {
  CreditMerchantAccountInput,
  CreditMerchantAccountResult,
  MerchantAccountBalance,
  SettlementRepositoryPort,
} from '../../domain/ports/settlement-repository.port';
import { MerchantAccountNotFoundError } from '../../domain/settlement.errors';
import {
  TYPEORM_SETTLEMENT_CONFIG,
  TYPEORM_SETTLEMENT_ENV_KEYS,
  TYPEORM_SETTLEMENT_ERRORS,
} from './typeorm-settlement.constants';

@Injectable()
export class TypeOrmSettlementRepository implements SettlementRepositoryPort {
  private readonly consumerGroup: string;

  /**
   * Inicializa el adaptador TypeORM de liquidación validando el grupo consumidor en modo fail-fast.
   *
   * @param dataSource - `DataSource` de TypeORM conectado a PostgreSQL.
   * @param configService - Servicio de configuración de NestJS.
   */
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(ConfigService) configService: ConfigService,
  ) {
    const groupId = (
      configService.get<string>(TYPEORM_SETTLEMENT_ENV_KEYS.KAFKA_SETTLEMENT_GROUP_ID) ??
      process.env[TYPEORM_SETTLEMENT_ENV_KEYS.KAFKA_SETTLEMENT_GROUP_ID] ??
      ''
    ).trim();

    if (!groupId) {
      throw new Error(TYPEORM_SETTLEMENT_ERRORS.MISSING_CONSUMER_GROUP);
    }

    this.consumerGroup = groupId;
  }

  /**
   * Acredita el saldo de la cuenta del comercio y registra el asiento contable en una sola transacción ACID.
   *
   * @param input - Datos del pago aprobado a liquidar en centavos `BigInt`.
   * @returns Resultado indicando si se acreditó o si el evento ya había sido procesado.
   */
  public async creditMerchantAccountAtomically(
    input: CreditMerchantAccountInput,
  ): Promise<CreditMerchantAccountResult> {
    return this.dataSource.transaction(async (manager) => {
      const insertResult = await manager
        .createQueryBuilder()
        .insert()
        .into(ProcessedEventEntity)
        .values({
          eventId: input.eventId,
          topic: TYPEORM_SETTLEMENT_CONFIG.TOPIC,
          consumerGroup: this.consumerGroup,
        })
        .orIgnore()
        .returning(['id'])
        .execute();

      const insertedRows = Array.isArray(insertResult.raw) ? insertResult.raw.length : 0;
      if (insertedRows === 0) {
        const existingAccount = await manager.findOne(AccountEntity, {
          where: { merchantId: input.merchantId, currency: input.currency },
        });

        return {
          credited: false,
          alreadyProcessed: true,
          accountId: existingAccount?.id ?? null,
          newAvailableCents: existingAccount?.availableCents ?? null,
        };
      }

      const account = await manager.findOne(AccountEntity, {
        where: { merchantId: input.merchantId, currency: input.currency },
        lock: { mode: TYPEORM_SETTLEMENT_CONFIG.LOCK_MODE },
      });

      if (!account) {
        throw new MerchantAccountNotFoundError();
      }

      const newAvailableCents = account.availableCents + input.amountCents;
      account.availableCents = newAvailableCents;
      await manager.save(AccountEntity, account);

      const ledgerEntry = manager.create(LedgerEntryEntity, {
        accountId: account.id,
        paymentOrderId: input.paymentId,
        eventId: input.eventId,
        entryType: LEDGER_ENTRY_TYPE.CREDIT,
        amountCents: input.amountCents,
        balanceAfterCents: newAvailableCents,
        currency: input.currency,
        description: `${TYPEORM_SETTLEMENT_CONFIG.LEDGER_DESCRIPTION_PREFIX} ${input.reference}`,
      });
      await manager.save(LedgerEntryEntity, ledgerEntry);

      return {
        credited: true,
        alreadyProcessed: false,
        accountId: account.id,
        newAvailableCents,
      };
    });
  }

  /**
   * Consulta las cuentas y saldos actuales en centavos `BigInt` de un comercio (lado lectura CQRS).
   *
   * @param merchantId - UUID del comercio a consultar.
   * @returns Arreglo de cuentas y saldos del comercio ordenados por código.
   */
  public async findMerchantBalances(merchantId: string): Promise<MerchantAccountBalance[]> {
    const accounts = await this.dataSource.getRepository(AccountEntity).find({
      where: { merchantId },
      order: { code: TYPEORM_SETTLEMENT_CONFIG.ORDER_ASC },
    });

    return accounts.map((account) => ({
      accountId: account.id,
      merchantId: account.merchantId,
      code: account.code,
      name: account.name,
      currency: account.currency,
      availableCents: account.availableCents,
      pendingCents: account.pendingCents,
      updatedAt: account.updatedAt,
    }));
  }
}
