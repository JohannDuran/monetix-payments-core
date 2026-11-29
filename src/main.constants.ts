export const MAIN_ENV_KEYS = {
  PORT: 'PORT',
  HOST: 'HOST',
} as const;

export const MAIN_DEFAULTS = {
  PORT: 3000,
  MIN_PORT: 1,
  MAX_PORT: 65_535,
  HOST: '0.0.0.0',
  LOGGER_CONTEXT: 'Bootstrap',
} as const;

export const MAIN_VALIDATION_PIPE_OPTIONS = {
  WHITELIST: true,
  FORBID_NON_WHITELISTED: true,
  TRANSFORM: true,
} as const;

export const MAIN_MESSAGES = {
  LISTENING_PREFIX: 'monetix-payments-core listening on',
  BOOTSTRAP_FAILED: 'Failed to bootstrap monetix-payments-core',
} as const;
