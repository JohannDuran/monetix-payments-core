export const KAFKA_PAYMENT_PUBLISHER_ENV_KEYS = {
  KAFKA_BROKERS: 'KAFKA_BROKERS',
  KAFKA_CLIENT_ID: 'KAFKA_CLIENT_ID',
} as const;

export const KAFKA_PAYMENT_PUBLISHER_CONFIG = {
  BROKERS_SEPARATOR: ',',
  ALLOW_AUTO_TOPIC_CREATION: false,
  IDEMPOTENT_PRODUCER: true,
} as const;

export const KAFKA_PAYMENT_PUBLISHER_ERRORS = {
  MISSING_BROKERS: 'KAFKA_BROKERS environment variable is required to initialize Kafka producer.',
  MISSING_CLIENT_ID:
    'KAFKA_CLIENT_ID environment variable is required to initialize Kafka producer.',
} as const;

export const KAFKA_PAYMENT_PUBLISHER_HEADERS = {
  EVENT_ID: 'event-id',
  EVENT_TYPE: 'event-type',
  OCCURRED_AT: 'occurred-at',
  TRACE_ID: 'x-trace-id',
} as const;

export const KAFKA_PAYMENT_PUBLISHER_LOG_MESSAGES = {
  CONNECTED: 'Kafka payment producer connected.',
  CONNECT_FAILED_PREFIX: 'Kafka payment producer initial connection deferred:',
  DISCONNECTED: 'Kafka payment producer disconnected cleanly.',
  PUBLISHED_PREFIX: 'Published payment.status-changed event:',
} as const;
