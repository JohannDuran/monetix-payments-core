import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MerchantEntity } from '../infrastructure/database/entities/merchant.entity';
import { PaymentOrderEntity } from '../infrastructure/database/entities/payment-order.entity';
import { CreatePaymentUseCase } from './application/create-payment.use-case';
import { GetPaymentQuery } from './application/get-payment.query';
import { ReversePaymentUseCase } from './application/reverse-payment.use-case';
import { PAYMENT_PORT_TOKENS } from './domain/payment.constants';
import type { AcquirerClientPort } from './domain/ports/acquirer-client.port';
import type { IdempotencyCachePort } from './domain/ports/idempotency-cache.port';
import type { PaymentEventPublisherPort } from './domain/ports/payment-event-publisher.port';
import type { PaymentLoggerPort } from './domain/ports/payment-logger.port';
import type { PaymentRepositoryPort } from './domain/ports/payment-repository.port';
import type { ReversalSchedulerPort } from './domain/ports/reversal-scheduler.port';
import { RedisIdempotencyCache } from './infrastructure/cache/redis-idempotency.cache';
import { SecretsService } from './infrastructure/gateways/secrets.service';
import { SimulatedAcquirerClient } from './infrastructure/gateways/simulated-acquirer.client';
import { PaymentsController } from './infrastructure/http/payments.controller';
import { StrictIntegerAmountPipe } from './infrastructure/http/strict-integer-amount.pipe';
import { NestPaymentLogger } from './infrastructure/logging/nest-payment.logger';
import { KafkaPaymentEventPublisher } from './infrastructure/messaging/kafka-payment-publisher.adapter';
import { TypeOrmPaymentRepository } from './infrastructure/persistence/typeorm-payment.repository';
import { BullMqReversalScheduler } from './infrastructure/queues/reversal-queue.scheduler';
import { BullMqReversalWorker } from './infrastructure/queues/reversal-queue.worker';

@Module({
  imports: [TypeOrmModule.forFeature([PaymentOrderEntity, MerchantEntity])],
  controllers: [PaymentsController],
  providers: [
    StrictIntegerAmountPipe,
    SecretsService,
    {
      provide: PAYMENT_PORT_TOKENS.PAYMENT_REPOSITORY,
      useClass: TypeOrmPaymentRepository,
    },
    {
      provide: PAYMENT_PORT_TOKENS.IDEMPOTENCY_CACHE,
      useClass: RedisIdempotencyCache,
    },
    {
      provide: PAYMENT_PORT_TOKENS.ACQUIRER_CLIENT,
      useClass: SimulatedAcquirerClient,
    },
    {
      provide: PAYMENT_PORT_TOKENS.EVENT_PUBLISHER,
      useClass: KafkaPaymentEventPublisher,
    },
    {
      provide: PAYMENT_PORT_TOKENS.REVERSAL_SCHEDULER,
      useClass: BullMqReversalScheduler,
    },
    {
      provide: PAYMENT_PORT_TOKENS.LOGGER,
      useClass: NestPaymentLogger,
    },
    {
      provide: CreatePaymentUseCase,
      useFactory: (
        paymentRepository: PaymentRepositoryPort,
        idempotencyCache: IdempotencyCachePort,
        acquirerClient: AcquirerClientPort,
        eventPublisher: PaymentEventPublisherPort,
        reversalScheduler: ReversalSchedulerPort,
        logger: PaymentLoggerPort,
      ) =>
        new CreatePaymentUseCase(
          paymentRepository,
          idempotencyCache,
          acquirerClient,
          eventPublisher,
          reversalScheduler,
          logger,
        ),
      inject: [
        PAYMENT_PORT_TOKENS.PAYMENT_REPOSITORY,
        PAYMENT_PORT_TOKENS.IDEMPOTENCY_CACHE,
        PAYMENT_PORT_TOKENS.ACQUIRER_CLIENT,
        PAYMENT_PORT_TOKENS.EVENT_PUBLISHER,
        PAYMENT_PORT_TOKENS.REVERSAL_SCHEDULER,
        PAYMENT_PORT_TOKENS.LOGGER,
      ],
    },
    {
      provide: ReversePaymentUseCase,
      useFactory: (
        paymentRepository: PaymentRepositoryPort,
        idempotencyCache: IdempotencyCachePort,
        acquirerClient: AcquirerClientPort,
        eventPublisher: PaymentEventPublisherPort,
        logger: PaymentLoggerPort,
      ) =>
        new ReversePaymentUseCase(
          paymentRepository,
          idempotencyCache,
          acquirerClient,
          eventPublisher,
          logger,
        ),
      inject: [
        PAYMENT_PORT_TOKENS.PAYMENT_REPOSITORY,
        PAYMENT_PORT_TOKENS.IDEMPOTENCY_CACHE,
        PAYMENT_PORT_TOKENS.ACQUIRER_CLIENT,
        PAYMENT_PORT_TOKENS.EVENT_PUBLISHER,
        PAYMENT_PORT_TOKENS.LOGGER,
      ],
    },
    {
      provide: GetPaymentQuery,
      useFactory: (paymentRepository: PaymentRepositoryPort) =>
        new GetPaymentQuery(paymentRepository),
      inject: [PAYMENT_PORT_TOKENS.PAYMENT_REPOSITORY],
    },
    BullMqReversalWorker,
  ],
  exports: [CreatePaymentUseCase, ReversePaymentUseCase, GetPaymentQuery],
})
export class PaymentsModule {}
