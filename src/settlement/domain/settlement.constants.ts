export const SETTLEMENT_EVENT_STATUS = {
  APPROVED: 'APPROVED',
  DECLINED: 'DECLINED',
  REVERSED: 'REVERSED',
} as const;

export type SettlementEventStatus =
  (typeof SETTLEMENT_EVENT_STATUS)[keyof typeof SETTLEMENT_EVENT_STATUS];

export const SETTLEMENT_LEDGER_ENTRY_TYPE = {
  CREDIT: 'CREDIT',
  DEBIT: 'DEBIT',
  REVERSAL: 'REVERSAL',
} as const;

export type SettlementLedgerEntryType =
  (typeof SETTLEMENT_LEDGER_ENTRY_TYPE)[keyof typeof SETTLEMENT_LEDGER_ENTRY_TYPE];

export const SETTLEMENT_MONEY_RULES = {
  MIN_AMOUNT_CENTS: 1n,
  CURRENCY_LENGTH: 3,
  SUPPORTED_CURRENCIES: ['MXN', 'USD'] as const,
  STRICT_INTEGER_PATTERN: /^\d+$/,
} as const;

export const SETTLEMENT_OUTCOMES = {
  CREDITED: 'CREDITED',
  DUPLICATE_IGNORED: 'DUPLICATE_IGNORED',
  NON_SETTLEABLE_IGNORED: 'NON_SETTLEABLE_IGNORED',
} as const;

export type SettlementOutcome = (typeof SETTLEMENT_OUTCOMES)[keyof typeof SETTLEMENT_OUTCOMES];

export const SETTLEMENT_ERROR_CODES = {
  INVALID_EVENT: 'SETTLEMENT_INVALID_EVENT',
  MERCHANT_ACCOUNT_NOT_FOUND: 'SETTLEMENT_MERCHANT_ACCOUNT_NOT_FOUND',
} as const;

export const SETTLEMENT_ERROR_MESSAGES = {
  INVALID_EVENT_PAYLOAD: 'Payment status changed event payload is invalid.',
  INVALID_EVENT_AMOUNT: 'Event amountCents must be a positive integer string in cents.',
  INVALID_EVENT_CURRENCY: 'Event currency must be a supported 3-letter ISO-4217 currency.',
  INVALID_EVENT_STATUS: 'Event status is not a recognized settlement status.',
  MERCHANT_ACCOUNT_NOT_FOUND: 'Merchant settlement account does not exist.',
} as const;

export const SETTLEMENT_PORT_TOKENS = {
  SETTLEMENT_REPOSITORY: 'SETTLEMENT_REPOSITORY_PORT',
  LOGGER: 'SETTLEMENT_LOGGER_PORT',
} as const;
