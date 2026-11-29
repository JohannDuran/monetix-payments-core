import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  type Consumer,
  type EachMessagePayload,
  type IHeaders,
  Kafka,
  type Producer,
  logLevel,
} from 'kafkajs';
import { sanitizeForLogs, sanitizeTextForLogs } from '../../../common/pci-sanitizer';
import { SettlePaymentUseCase } from '../../application/settle-payment.use-case';
import type { RawSettlementPaymentEvent } from '../../domain/payment-status-changed.event';
import {
  KAFKA_SETTLEMENT_CONFIG,
  KAFKA_SETTLEMENT_ENV_KEYS,
  KAFKA_SETTLEMENT_ERRORS,
  KAFKA_SETTLEMENT_HEADERS,
  KAFKA_SETTLEMENT_LOG_MESSAGES,
  KAFKA_SETTLEMENT_TOPICS,
} from './kafka-settlement-consumer.constants';

/**
 * Extrae una cabecera Kafka como cadena UTF-8 segura.
 *
 * @param headers - Diccionario de cabeceras del mensaje Kafka.
 * @param key - Nombre de la cabecera a leer.
 * @returns Valor recortado o `undefined` si no existe.
 */
function extractHeaderString(headers: IHeaders | undefined, key: string): string | undefined {
  if (!headers) {
    return undefined;
  }

  const rawValue = headers[key];
  const singleValue = Array.isArray(rawValue) ? rawValue[0] : rawValue;
  if (typeof singleValue === 'string') {
    const trimmed = singleValue.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }

  if (Buffer.isBuffer(singleValue)) {
    const trimmed = singleValue.toString(KAFKA_SETTLEMENT_CONFIG.ENCODING).trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }

  return undefined;
}

/**
 * Pausa asíncrona utilizada para aplicar backoff exponencial entre reintentos de consumo.
 *
 * @param delayMs - Tiempo de espera en milisegundos.
 * @returns Promesa resuelta al transcurrir el tiempo indicado.
 */
function waitDelay(delayMs: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, delayMs);
  });
}

@Injectable()
export class KafkaSettlementConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaSettlementConsumer.name);
  private readonly consumer: Consumer;
  private readonly dlqProducer: Producer;
  private isRunning = false;

  /**
   * Inicializa el consumidor Kafka de liquidación y el productor DLQ en modo fail-fast.
   *
   * @param configService - Servicio de configuración de NestJS.
   * @param settlePaymentUseCase - Caso de uso de acreditación idempotente de pagos.
   */
  constructor(
    @Inject(ConfigService) configService: ConfigService,
    @Inject(SettlePaymentUseCase) private readonly settlePaymentUseCase: SettlePaymentUseCase,
  ) {
    const rawBrokers = (
      configService.get<string>(KAFKA_SETTLEMENT_ENV_KEYS.KAFKA_BROKERS) ??
      process.env[KAFKA_SETTLEMENT_ENV_KEYS.KAFKA_BROKERS] ??
      ''
    ).trim();

    const brokers = rawBrokers
      .split(KAFKA_SETTLEMENT_CONFIG.BROKERS_SEPARATOR)
      .map((broker) => broker.trim())
      .filter((broker) => broker.length > 0);

    if (brokers.length === 0) {
      throw new Error(KAFKA_SETTLEMENT_ERRORS.MISSING_BROKERS);
    }

    const clientId = (
      configService.get<string>(KAFKA_SETTLEMENT_ENV_KEYS.KAFKA_CLIENT_ID) ??
      process.env[KAFKA_SETTLEMENT_ENV_KEYS.KAFKA_CLIENT_ID] ??
      ''
    ).trim();

    if (!clientId) {
      throw new Error(KAFKA_SETTLEMENT_ERRORS.MISSING_CLIENT_ID);
    }

    const groupId = (
      configService.get<string>(KAFKA_SETTLEMENT_ENV_KEYS.KAFKA_SETTLEMENT_GROUP_ID) ??
      process.env[KAFKA_SETTLEMENT_ENV_KEYS.KAFKA_SETTLEMENT_GROUP_ID] ??
      ''
    ).trim();

    if (!groupId) {
      throw new Error(KAFKA_SETTLEMENT_ERRORS.MISSING_GROUP_ID);
    }

    const kafka = new Kafka({
      clientId,
      brokers,
      logLevel: logLevel.ERROR,
    });

    this.consumer = kafka.consumer({
      groupId,
      allowAutoTopicCreation: KAFKA_SETTLEMENT_CONFIG.ALLOW_AUTO_TOPIC_CREATION,
    });

    this.dlqProducer = kafka.producer({
      allowAutoTopicCreation: KAFKA_SETTLEMENT_CONFIG.ALLOW_AUTO_TOPIC_CREATION,
      idempotent: KAFKA_SETTLEMENT_CONFIG.IDEMPOTENT_DLQ_PRODUCER,
    });
  }

  /**
   * Conecta el consumidor y el productor DLQ al arrancar el módulo y se suscribe a `payment.status-changed`.
   */
  public async onModuleInit(): Promise<void> {
    try {
      await this.dlqProducer.connect();
      await this.consumer.connect();
      await this.consumer.subscribe({
        topic: KAFKA_SETTLEMENT_TOPICS.SOURCE,
        fromBeginning: KAFKA_SETTLEMENT_CONFIG.FROM_BEGINNING,
      });

      this.isRunning = true;
      await this.consumer.run({
        eachMessage: async (payload: EachMessagePayload) => {
          await this.processMessageWithRetries(payload);
        },
      });

      this.logger.log(KAFKA_SETTLEMENT_LOG_MESSAGES.STARTED);
    } catch (error: unknown) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`${KAFKA_SETTLEMENT_LOG_MESSAGES.START_FAILED_PREFIX} ${reason}`);
    }
  }

  /**
   * Desconecta limpiamente consumidor y productor DLQ durante el apagado de la aplicación.
   */
  public async onModuleDestroy(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    this.isRunning = false;
    await this.consumer.disconnect();
    await this.dlqProducer.disconnect();
    this.logger.log(KAFKA_SETTLEMENT_LOG_MESSAGES.DISCONNECTED);
  }

  /**
   * Procesa un mensaje Kafka aplicando hasta 3 reintentos con backoff exponencial y envío a DLQ.
   *
   * @param payload - Carga completa del mensaje Kafka recibido por partición.
   */
  private async processMessageWithRetries(payload: EachMessagePayload): Promise<void> {
    const traceId = extractHeaderString(payload.message.headers, KAFKA_SETTLEMENT_HEADERS.TRACE_ID);
    let lastError: unknown;

    for (let attempt = 1; attempt <= KAFKA_SETTLEMENT_CONFIG.MAX_RETRIES; attempt += 1) {
      try {
        const rawValue = payload.message.value?.toString(KAFKA_SETTLEMENT_CONFIG.ENCODING) ?? '';
        if (!rawValue) {
          throw new Error(KAFKA_SETTLEMENT_ERRORS.EMPTY_MESSAGE);
        }

        const parsed = JSON.parse(rawValue) as RawSettlementPaymentEvent;
        await this.settlePaymentUseCase.execute({
          ...parsed,
          traceId: traceId ?? parsed.traceId,
        });
        return;
      } catch (error: unknown) {
        lastError = error;
        const reason = sanitizeTextForLogs(error instanceof Error ? error.message : String(error));
        this.logger.warn(
          JSON.stringify(
            sanitizeForLogs({
              event: KAFKA_SETTLEMENT_LOG_MESSAGES.RETRY_ATTEMPT,
              traceId,
              topic: payload.topic,
              partition: payload.partition,
              offset: payload.message.offset,
              attempt,
              maxRetries: KAFKA_SETTLEMENT_CONFIG.MAX_RETRIES,
              reason,
            }),
          ),
        );

        if (attempt < KAFKA_SETTLEMENT_CONFIG.MAX_RETRIES) {
          const backoffMs = KAFKA_SETTLEMENT_CONFIG.RETRY_BASE_DELAY_MS * 2 ** (attempt - 1);
          await waitDelay(backoffMs);
        }
      }
    }

    await this.publishToDlq(payload, traceId, lastError);
  }

  /**
   * Publica en `payment.status-changed.dlq` un mensaje que falló tras agotar los reintentos.
   *
   * @param payload - Mensaje original que falló al procesarse.
   * @param traceId - Identificador de trazabilidad propagado, si existe.
   * @param error - Último error capturado durante los reintentos.
   */
  private async publishToDlq(
    payload: EachMessagePayload,
    traceId: string | undefined,
    error: unknown,
  ): Promise<void> {
    const reason = sanitizeTextForLogs(error instanceof Error ? error.message : String(error));

    try {
      await this.dlqProducer.send({
        topic: KAFKA_SETTLEMENT_TOPICS.DLQ,
        messages: [
          {
            key: payload.message.key,
            value: payload.message.value,
            headers: {
              ...(traceId ? { [KAFKA_SETTLEMENT_HEADERS.TRACE_ID]: traceId } : {}),
              [KAFKA_SETTLEMENT_HEADERS.DLQ_ERROR_REASON]: reason,
              [KAFKA_SETTLEMENT_HEADERS.DLQ_ORIGINAL_TOPIC]: payload.topic,
              [KAFKA_SETTLEMENT_HEADERS.DLQ_FAILED_AT]: new Date().toISOString(),
            },
          },
        ],
      });

      this.logger.error(
        JSON.stringify(
          sanitizeForLogs({
            event: KAFKA_SETTLEMENT_LOG_MESSAGES.SENT_TO_DLQ,
            traceId,
            topic: payload.topic,
            partition: payload.partition,
            offset: payload.message.offset,
            reason,
          }),
        ),
      );
    } catch (dlqError: unknown) {
      const dlqReason = sanitizeTextForLogs(
        dlqError instanceof Error ? dlqError.message : String(dlqError),
      );
      this.logger.error(
        JSON.stringify(
          sanitizeForLogs({
            event: KAFKA_SETTLEMENT_LOG_MESSAGES.DLQ_PUBLISH_FAILED,
            traceId,
            reason: dlqReason,
          }),
        ),
      );
    }
  }
}
