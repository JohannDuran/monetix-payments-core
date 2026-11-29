import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountEntity } from '../infrastructure/database/entities/account.entity';
import { LedgerEntryEntity } from '../infrastructure/database/entities/ledger-entry.entity';
import { ProcessedEventEntity } from '../infrastructure/database/entities/processed-event.entity';
import { GetMerchantBalanceQuery } from './application/get-merchant-balance.query';
import { SettlePaymentUseCase } from './application/settle-payment.use-case';
import type { SettlementLoggerPort } from './domain/ports/settlement-logger.port';
import type { SettlementRepositoryPort } from './domain/ports/settlement-repository.port';
import { SETTLEMENT_PORT_TOKENS } from './domain/settlement.constants';
import { SettlementController } from './infrastructure/http/settlement.controller';
import { NestSettlementLogger } from './infrastructure/logging/nest-settlement.logger';
import { KafkaSettlementConsumer } from './infrastructure/messaging/kafka-settlement-consumer.adapter';
import { TypeOrmSettlementRepository } from './infrastructure/persistence/typeorm-settlement.repository';

@Module({
  imports: [TypeOrmModule.forFeature([AccountEntity, LedgerEntryEntity, ProcessedEventEntity])],
  controllers: [SettlementController],
  providers: [
    {
      provide: SETTLEMENT_PORT_TOKENS.SETTLEMENT_REPOSITORY,
      useClass: TypeOrmSettlementRepository,
    },
    {
      provide: SETTLEMENT_PORT_TOKENS.LOGGER,
      useClass: NestSettlementLogger,
    },
    {
      provide: SettlePaymentUseCase,
      useFactory: (settlementRepository: SettlementRepositoryPort, logger: SettlementLoggerPort) =>
        new SettlePaymentUseCase(settlementRepository, logger),
      inject: [SETTLEMENT_PORT_TOKENS.SETTLEMENT_REPOSITORY, SETTLEMENT_PORT_TOKENS.LOGGER],
    },
    {
      provide: GetMerchantBalanceQuery,
      useFactory: (settlementRepository: SettlementRepositoryPort) =>
        new GetMerchantBalanceQuery(settlementRepository),
      inject: [SETTLEMENT_PORT_TOKENS.SETTLEMENT_REPOSITORY],
    },
    KafkaSettlementConsumer,
  ],
  exports: [SettlePaymentUseCase, GetMerchantBalanceQuery],
})
export class SettlementModule {}
