export const APP_CONFIG_OPTIONS = {
  IS_GLOBAL: true,
} as const;

export const APP_THROTTLER_DEFAULTS = {
  NAME: 'default',
  TTL_MS: 60_000,
  LIMIT: 100,
} as const;
