import {
  type DomainPaymentStatus,
  PAYMENT_ERROR_CODES,
  PAYMENT_ERROR_MESSAGES,
} from './payment.constants';

export class PaymentDomainError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = new.target.name;
    this.code = code;
  }
}

export class InvalidPaymentAmountError extends PaymentDomainError {
  constructor() {
    super(PAYMENT_ERROR_CODES.INVALID_AMOUNT, PAYMENT_ERROR_MESSAGES.AMOUNT_MUST_BE_POSITIVE);
  }
}

export class InvalidPaymentCurrencyError extends PaymentDomainError {
  constructor() {
    super(PAYMENT_ERROR_CODES.INVALID_CURRENCY, PAYMENT_ERROR_MESSAGES.UNSUPPORTED_CURRENCY);
  }
}

export class InvalidCardTokenError extends PaymentDomainError {
  constructor() {
    super(PAYMENT_ERROR_CODES.INVALID_CARD_TOKEN, PAYMENT_ERROR_MESSAGES.INVALID_CARD_TOKEN);
  }
}

export class InvalidPaymentStateTransitionError extends PaymentDomainError {
  constructor(from: DomainPaymentStatus, to: DomainPaymentStatus) {
    super(
      PAYMENT_ERROR_CODES.INVALID_STATE_TRANSITION,
      `${PAYMENT_ERROR_MESSAGES.INVALID_STATE_TRANSITION_PREFIX} ${from} -> ${to}`,
    );
  }
}

export class IdempotencyConflictError extends PaymentDomainError {
  constructor() {
    super(PAYMENT_ERROR_CODES.IDEMPOTENCY_CONFLICT, PAYMENT_ERROR_MESSAGES.IDEMPOTENCY_CONFLICT);
  }
}

export class MerchantNotFoundError extends PaymentDomainError {
  constructor() {
    super(PAYMENT_ERROR_CODES.MERCHANT_NOT_FOUND, PAYMENT_ERROR_MESSAGES.MERCHANT_NOT_FOUND);
  }
}

export class PaymentInProgressError extends PaymentDomainError {
  constructor() {
    super(PAYMENT_ERROR_CODES.PAYMENT_IN_PROGRESS, PAYMENT_ERROR_MESSAGES.PAYMENT_IN_PROGRESS);
  }
}
