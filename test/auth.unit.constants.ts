export const AUTH_TEST_IDS = {
  MERCHANT_ID: '22222222-2222-4222-8222-222222222222',
  NOT_A_UUID: 'merchant-demo',
} as const;

export const AUTH_TEST_SECRETS = {
  VALID: 'unit-test-secret-monetix-jwt-000000000001',
  OTHER: 'unit-test-secret-monetix-jwt-000000000002',
  WEAK: 'short-secret',
} as const;

export const AUTH_TEST_TIMES = {
  NOW_SECONDS: 1_764_400_000,
  TTL_SECONDS: 3_600,
  AFTER_EXPIRY_SECONDS: 1_764_400_000 + 3_600 + 31,
} as const;

export const AUTH_TEST_TOKENS = {
  MALFORMED: 'not-a-jwt',
  BEARER_PREFIX: 'Bearer ',
} as const;
