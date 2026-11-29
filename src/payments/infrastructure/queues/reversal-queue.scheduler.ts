import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import type { ReversalSchedulerPort } from '../../domain/ports/reversal-scheduler.port';
import {
  buildBullMqConnectionOptions,
  resolveReversalQueueName,
} from './reversal-queue.connection';
import { REVERSAL_QUEUE_CONFIG, REVERSAL_QUEUE_LOG_MESSAGES } from './reversal-queue.constants';

export interface ReversalJobPayload {
  paymentId: string;
}

@Injectable()
export class BullMqReversalScheduler implements ReversalSchedulerPort, OnModuleDestroy {
  private readonly logger = new Logger(BullMqReversalScheduler.name);
  private readonly queue: Queue<ReversalJobPayload>;

  constructor(@Inject(ConfigService) configService: ConfigService) {
    this.queue = new Queue<ReversalJobPayload>(resolveReversalQueueName(configService), {
      connection: buildBullMqConnectionOptions(configService),
      defaultJobOptions: {
        delay: REVERSAL_QUEUE_CONFIG.JOB_INITIAL_DELAY_MS,
        attempts: REVERSAL_QUEUE_CONFIG.JOB_ATTEMPTS,
        backoff: {
          type: REVERSAL_QUEUE_CONFIG.BACKOFF_TYPE,
          delay: REVERSAL_QUEUE_CONFIG.BACKOFF_DELAY_MS,
        },
        removeOnComplete: REVERSAL_QUEUE_CONFIG.REMOVE_ON_COMPLETE,
        removeOnFail: REVERSAL_QUEUE_CONFIG.REMOVE_ON_FAIL_COUNT,
      },
    });
  }

  /**
   * Agenda un trabajo BullMQ deduplicado por `jobId = paymentId` para revertir un cobro en timeout.
   *
   * @param paymentId - Identificador UUID de la orden en estado `PENDING_REVERSAL`.
   */
  public scheduleReversal(paymentId: string): void {
    void this.enqueueReversal(paymentId);
  }

  /**
   * Cierra la instancia `Queue` de BullMQ durante el apagado de la aplicación.
   */
  public async onModuleDestroy(): Promise<void> {
    await this.queue.close();
    this.logger.log(REVERSAL_QUEUE_LOG_MESSAGES.QUEUE_CLOSED);
  }

  /**
   * Inserta el job en Redis manejando errores de red sin producir rechazos no controlados.
   *
   * @param paymentId - Identificador UUID de la orden pendiente de reverso.
   */
  private async enqueueReversal(paymentId: string): Promise<void> {
    try {
      await this.queue.add(REVERSAL_QUEUE_CONFIG.JOB_NAME, { paymentId }, { jobId: paymentId });
      this.logger.log(`${REVERSAL_QUEUE_LOG_MESSAGES.SCHEDULED_PREFIX} ${paymentId}`);
    } catch (error: unknown) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(`${REVERSAL_QUEUE_LOG_MESSAGES.SCHEDULE_FAILED_PREFIX} ${reason}`);
    }
  }
}
