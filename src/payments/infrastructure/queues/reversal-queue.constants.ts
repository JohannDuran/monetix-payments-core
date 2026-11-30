export const REVERSAL_QUEUE_ENV_KEYS = {
  REDIS_URL: 'REDIS_URL',
  REVERSAL_QUEUE_NAME: 'REVERSAL_QUEUE_NAME',
  DISABLE_BACKGROUND_WORKERS: 'DISABLE_BACKGROUND_WORKERS',
} as const;

export const REVERSAL_QUEUE_CONFIG = {
  JOB_NAME: 'reverse-payment',
  DEFAULT_REDIS_PORT: 6379,
  JOB_INITIAL_DELAY_MS: 1_000,
  JOB_ATTEMPTS: 3,
  BACKOFF_TYPE: 'exponential',
  BACKOFF_DELAY_MS: 2_000,
  REMOVE_ON_COMPLETE: true,
  REMOVE_ON_FAIL_COUNT: 100,
  WORKER_CONCURRENCY: 5,
  TRUE_FLAG: 'true',
} as const;

export const REVERSAL_QUEUE_ERRORS = {
  MISSING_REDIS_URL: 'REDIS_URL environment variable is required to initialize BullMQ.',
  INVALID_REDIS_URL: 'REDIS_URL must be a valid Redis connection URL.',
  MISSING_QUEUE_NAME: 'REVERSAL_QUEUE_NAME environment variable is required to initialize BullMQ.',
} as const;

export const REVERSAL_QUEUE_LOG_MESSAGES = {
  SCHEDULED_PREFIX: 'Scheduled BullMQ reversal job for paymentId:',
  SCHEDULE_FAILED_PREFIX: 'Failed to enqueue BullMQ reversal job:',
  WORKER_STARTED: 'BullMQ payment reversal worker started.',
  WORKER_DISABLED: 'BullMQ payment reversal worker disabled by configuration.',
  WORKER_COMPLETED_PREFIX: 'Completed reversal job for paymentId:',
  WORKER_FAILED_PREFIX: 'Reversal job failed for paymentId:',
  QUEUE_CLOSED: 'BullMQ reversal queue closed cleanly.',
  WORKER_CLOSED: 'BullMQ reversal worker closed cleanly.',
  REVERSAL_RETRY_ERROR: 'Reversal did not complete; triggering BullMQ retry.',
} as const;
