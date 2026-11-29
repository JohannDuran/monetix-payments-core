/*
 * Se definen constantes para el servicio de secretos (SecretsService).
 */
export const SECRETS_ENV_KEYS = {
  AWS_REGION: 'AWS_REGION',
  AWS_ENDPOINT_URL: 'AWS_ENDPOINT_URL',
  AWS_ACCESS_KEY_ID: 'AWS_ACCESS_KEY_ID',
  AWS_SECRET_ACCESS_KEY: 'AWS_SECRET_ACCESS_KEY',
  ACQUIRER_SECRET_NAME: 'ACQUIRER_SECRET_NAME',
} as const;

export const SECRETS_DEFAULTS = {
  FALLBACK_PROVIDER: 'sandbox_acquirer_fallback',
} as const;

export const SECRETS_ERRORS = {
  MISSING_AWS_REGION: 'AWS_REGION environment variable is required for SecretsService.',
  MISSING_ACQUIRER_SECRET_NAME:
    'ACQUIRER_SECRET_NAME environment variable is required for SecretsService.',
} as const;

export const SECRETS_LOG_MESSAGES = {
  LOADED_SECRET: 'Acquirer secret metadata loaded from Secrets Manager.',
  FALLBACK_ACTIVE_PREFIX: 'Secrets Manager unavailable; using fallback metadata:',
} as const;
