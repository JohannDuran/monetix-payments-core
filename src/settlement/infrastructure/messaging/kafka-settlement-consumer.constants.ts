export const KAFKA_SETTLEMENT_ENV_KEYS = {
  KAFKA_BROKERS: 'KAFKA_BROKERS',
  KAFKA_CLIENT_ID: 'KAFKA_CLIENT_ID',
  KAFKA_SETTLEMENT_GROUP_ID: 'KAFKA_SETTLEMENT_GROUP_ID',
} as const;

export const KAFKA_SETTLEMENT_ERRORS = {
  MISSING_BROKERS:
    'KAFKA_BROKERS environment variable is required to initialize settlement consumer.',
  MISSING_CLIENT_ID:
    'KAFKA_CLIENT_ID environment variable is required to initialize settlement consumer.',
  MISSING_GROUP_ID:
    'KAFKA_SETTLEMENT_GROUP_ID environment variable is required to initialize settlement consumer.',
  EMPTY_MESSAGE: 'Kafka message value is empty.',
} as const;

export const KAFKA_SETTLEMENT_TOPICS = {
  SOURCE: 'payment.status-changed',
  DLQ: 'payment.status-changed.dlq',
} as const;

export const KAFKA_SETTLEMENT_CONFIG = {
  BROKERS_SEPARATOR: ',',
  ALLOW_AUTO_TOPIC_CREATION: false,
  IDEMPOTENT_DLQ_PRODUCER: true,
  FROM_BEGINNING: false,
  MAX_RETRIES: 3,
  RETRY_BASE_DELAY_MS: 200,
  ENCODING: 'utf8',
} as const;

export const KAFKA_SETTLEMENT_HEADERS = {
  TRACE_ID: 'x-trace-id',
  DLQ_ERROR_REASON: 'dlq-error-reason',
  DLQ_ORIGINAL_TOPIC: 'dlq-original-topic',
  DLQ_FAILED_AT: 'dlq-failed-at',
} as const;

export const KAFKA_SETTLEMENT_LOG_MESSAGES = {
  STARTED: 'Kafka settlement consumer subscribed and running.',
  START_FAILED_PREFIX: 'Kafka settlement consumer startup deferred:',
  DISCONNECTED: 'Kafka settlement consumer and DLQ producer disconnected cleanly.',
  RETRY_ATTEMPT: 'settlement_kafka_retry_attempt',
  SENT_TO_DLQ: 'settlement_kafka_sent_to_dlq',
  DLQ_PUBLISH_FAILED: 'settlement_kafka_dlq_publish_failed',
} as const;
