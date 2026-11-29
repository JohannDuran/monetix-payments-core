import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type Job, Worker } from 'bullmq';
import { ReversePaymentUseCase } from '../../application/reverse-payment.use-case';
import {
  buildBullMqConnectionOptions,
  resolveReversalQueueName,
} from './reversal-queue.connection';
import {
  REVERSAL_QUEUE_CONFIG,
  REVERSAL_QUEUE_ENV_KEYS,
  REVERSAL_QUEUE_LOG_MESSAGES,
} from './reversal-queue.constants';
import type { ReversalJobPayload } from './reversal-queue.scheduler';

@Injectable()
export class BullMqReversalWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BullMqReversalWorker.name);
  private worker: Worker<ReversalJobPayload> | null = null;

  constructor(
    @Inject(ConfigService) private readonly configService: ConfigService,
    @Inject(ReversePaymentUseCase) private readonly reversePaymentUseCase: ReversePaymentUseCase,
  ) {}

  /**
   * Inicia el worker de BullMQ que consume trabajos de reverso con reintentos exponenciales.
   */
  public onModuleInit(): void {
    const disabledFlag = (
      this.configService.get<string>(REVERSAL_QUEUE_ENV_KEYS.DISABLE_BACKGROUND_WORKERS) ??
      process.env[REVERSAL_QUEUE_ENV_KEYS.DISABLE_BACKGROUND_WORKERS] ??
      ''
    )
      .trim()
      .toLowerCase();

    if (disabledFlag === REVERSAL_QUEUE_CONFIG.TRUE_FLAG) {
      this.logger.log(REVERSAL_QUEUE_LOG_MESSAGES.WORKER_DISABLED);
      return;
    }

    this.worker = new Worker<ReversalJobPayload>(
      resolveReversalQueueName(this.configService),
      async (job: Job<ReversalJobPayload>) => this.processJob(job),
      {
        connection: buildBullMqConnectionOptions(this.configService),
        concurrency: REVERSAL_QUEUE_CONFIG.WORKER_CONCURRENCY,
      },
    );

    this.worker.on('failed', (job: Job<ReversalJobPayload> | undefined, error: Error) => {
      this.logger.error(
        `${REVERSAL_QUEUE_LOG_MESSAGES.WORKER_FAILED_PREFIX} ${job?.data.paymentId ?? 'unknown'} (${error.message})`,
      );
    });

    this.logger.log(REVERSAL_QUEUE_LOG_MESSAGES.WORKER_STARTED);
  }

  /**
   * Detiene limpiamente el worker BullMQ esperando los jobs en vuelo al apagar la app.
   */
  public async onModuleDestroy(): Promise<void> {
    if (!this.worker) {
      return;
    }

    await this.worker.close();
    this.worker = null;
    this.logger.log(REVERSAL_QUEUE_LOG_MESSAGES.WORKER_CLOSED);
  }

  /**
   * Ejecuta `ReversePaymentUseCase` para el trabajo recibido y dispara reintento si falla el adquirente.
   *
   * @param job - Trabajo BullMQ con el `paymentId` pendiente de reverso.
   */
  private async processJob(job: Job<ReversalJobPayload>): Promise<void> {
    const result = await this.reversePaymentUseCase.execute(job.data.paymentId);
    if (!result.reversed && !result.skipped) {
      throw new Error(result.reason ?? REVERSAL_QUEUE_LOG_MESSAGES.REVERSAL_RETRY_ERROR);
    }

    this.logger.log(`${REVERSAL_QUEUE_LOG_MESSAGES.WORKER_COMPLETED_PREFIX} ${job.data.paymentId}`);
  }
}
