/**
 * Constantes externalizadas para la autenticación de comercios con JWT (HS256).
 */
export const AUTH_ENV_KEYS = {
  JWT_SECRET: 'JWT_SECRET',
} as const;

export const AUTH_JWT_RULES = {
  ALGORITHM: 'HS256',
  TYPE: 'JWT',
  HMAC_DIGEST: 'sha256',
  ENCODING: 'base64url',
  SEGMENT_SEPARATOR: '.',
  SEGMENT_COUNT: 3,
  MIN_SECRET_LENGTH: 32,
  CLOCK_SKEW_SECONDS: 30,
  DEFAULT_TTL_SECONDS: 3_600,
  MERCHANT_ID_PATTERN: /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
} as const;

export const AUTH_HTTP = {
  AUTHORIZATION_HEADER: 'authorization',
  BEARER_PREFIX: 'Bearer ',
  IS_PUBLIC_METADATA_KEY: 'monetix:isPublic',
  OPENAPI_SCHEME_NAME: 'merchant-jwt',
  OPENAPI_BEARER_FORMAT: 'JWT',
} as const;

export const AUTH_ERRORS = {
  MISSING_SECRET: 'JWT_SECRET is required to authenticate merchants.',
  WEAK_SECRET: 'JWT_SECRET must be at least 32 characters long.',
  MALFORMED_TOKEN: 'Malformed JWT.',
  UNSUPPORTED_ALGORITHM: 'Unsupported JWT algorithm.',
  INVALID_SIGNATURE: 'Invalid JWT signature.',
  EXPIRED_TOKEN: 'JWT has expired.',
  MISSING_EXPIRATION: 'JWT must include a numeric exp claim.',
  INVALID_SUBJECT: 'JWT sub must be a merchant UUID.',
} as const;

export const AUTH_HTTP_MESSAGES = {
  UNAUTHORIZED: 'Missing or invalid bearer token.',
  MERCHANT_MISMATCH: 'Token is not allowed to operate on this merchant.',
} as const;
