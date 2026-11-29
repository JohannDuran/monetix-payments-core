export const SEED_MERCHANT_DATA = {
  ID: '22222222-2222-4222-8222-222222222222',
  CODE: 'MONETIX_DEMO_MX',
  NAME: 'Monetix Demo Merchant MX',
  CURRENCY: 'MXN',
  IS_ACTIVE: true,
} as const;

export const SEED_ACCOUNT_DATA = {
  ID: '33333333-3333-4333-8333-333333333333',
  CODE: 'MAIN_MXN',
  NAME: 'Cuenta Principal MXN',
  CURRENCY: 'MXN',
  INITIAL_BALANCE_CENTS: 0n,
} as const;

export const SEED_CONFLICT_COLUMNS = {
  MERCHANT: ['id'],
  ACCOUNT: ['merchantId', 'code'],
} as const;

export const SEED_MESSAGES = {
  MERCHANT_READY: 'Comercio demo verificado en PostgreSQL',
  ACCOUNT_READY: 'Cuenta principal verificada en PostgreSQL',
  SEED_FAILED: 'Error ejecutando seed del comercio demo',
} as const;

export const SEED_EXIT_CODES = {
  SUCCESS: 0,
  FAILURE: 1,
} as const;
