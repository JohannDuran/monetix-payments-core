import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, type Producer, logLevel } from 'kafkajs';
import { PAYMENT_EVENTS } from '../../domain/payment.constants';
import type {
  PaymentEventPublisherPort,
  PaymentStatusChangedEvent,
} from '../../domain/ports/payment-event-publisher.port';
import {
  KAFKA_PAYMENT_PUBLISHER_CONFIG,
  KAFKA_PAYMENT_PUBLISHER_ENV_KEYS,
  KAFKA_PAYMENT_PUBLISHER_ERRORS,
  KAFKA_PAYMENT_PUBLISHER_HEADERS,
  KAFKA_PAYMENT_PUBLISHER_LOG_MESSAGES,
} from './kafka-payment-publisher.constants';

@Injectable()
export class KafkaPaymentEventPublisher
  implements PaymentEventPublisherPort, OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(KafkaPaymentEventPublisher.name);
  private readonly producer: Producer;
  private isConnected = false;

  constructor(@Inject(ConfigService) configService: ConfigService) {
    const rawBrokers = (
      configService.get<string>(KAFKA_PAYMENT_PUBLISHER_ENV_KEYS.KAFKA_BROKERS) ??
      process.env[KAFKA_PAYMENT_PUBLISHER_ENV_KEYS.KAFKA_BROKERS] ??
      ''
    ).trim();

    const brokers = rawBrokers
      .split(KAFKA_PAYMENT_PUBLISHER_CONFIG.BROKERS_SEPARATOR)
      .map((broker) => broker.trim())
      .filter((broker) => broker.length > 0);

    if (brokers.length === 0) {
      throw new Error(KAFKA_PAYMENT_PUBLISHER_ERRORS.MISSING_BROKERS);
    }

    const clientId = (
      configService.get<string>(KAFKA_PAYMENT_PUBLISHER_ENV_KEYS.KAFKA_CLIENT_ID) ??
      process.env[KAFKA_PAYMENT_PUBLISHER_ENV_KEYS.KAFKA_CLIENT_ID] ??
      ''
    ).trim();

    if (!clientId) {
      throw new Error(KAFKA_PAYMENT_PUBLISHER_ERRORS.MISSING_CLIENT_ID);
    }

    const kafka = new Kafka({
      clientId,
      brokers,
      logLevel: logLevel.ERROR,
    });

    this.producer = kafka.producer({
      allowAutoTopicCreation: KAFKA_PAYMENT_PUBLISHER_CONFIG.ALLOW_AUTO_TOPIC_CREATION,
      idempotent: KAFKA_PAYMENT_PUBLISHER_CONFIG.IDEMPOTENT_PRODUCER,
    });
  }

  /**
   * Intenta conectar el productor Kafka durante el arranque sin bloquear si el broker aún inicia.
   */
  public async onModuleInit(): Promise<void> {
    try {
      await this.ensureConnected();
    } catch (error: unknown) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`${KAFKA_PAYMENT_PUBLISHER_LOG_MESSAGES.CONNECT_FAILED_PREFIX} ${reason}`);
    }
  }

  /**
   * Publica el evento `payment.status-changed` particionado por `merchantId` para preservar orden.
   *
   * @param event - Payload del evento para `APPROVED`, `DECLINED` o `REVERSED`.
   */
  public async publishStatusChanged(event: PaymentStatusChangedEvent): Promise<void> {
    await this.ensureConnected();

    await this.producer.send({
      topic: PAYMENT_EVENTS.STATUS_CHANGED_TOPIC,
      messages: [
        {
          key: event.merchantId,
          value: JSON.stringify(event),
          headers: {
            [KAFKA_PAYMENT_PUBLISHER_HEADERS.EVENT_ID]: event.eventId,
            [KAFKA_PAYMENT_PUBLISHER_HEADERS.EVENT_TYPE]: event.eventType,
            [KAFKA_PAYMENT_PUBLISHER_HEADERS.OCCURRED_AT]: event.occurredAt,
            ...(event.traceId ? { [KAFKA_PAYMENT_PUBLISHER_HEADERS.TRACE_ID]: event.traceId } : {}),
          },
        },
      ],
    });

    this.logger.log(
      `${KAFKA_PAYMENT_PUBLISHER_LOG_MESSAGES.PUBLISHED_PREFIX} ${event.eventId} (${event.status})`,
    );
  }

  /**
   * Desconecta limpiamente el productor Kafka durante el apagado de la aplicación.
   */
  public async onModuleDestroy(): Promise<void> {
    if (!this.isConnected) {
      return;
    }

    await this.producer.disconnect();
    this.isConnected = false;
    this.logger.log(KAFKA_PAYMENT_PUBLISHER_LOG_MESSAGES.DISCONNECTED);
  }

  /**
   * Garantiza que la conexión del productor Kafka esté establecida antes de emitir mensajes.
   */
  private async ensureConnected(): Promise<void> {
    if (this.isConnected) {
      return;
    }

    await this.producer.connect();
    this.isConnected = true;
    this.logger.log(KAFKA_PAYMENT_PUBLISHER_LOG_MESSAGES.CONNECTED);
  }
}
