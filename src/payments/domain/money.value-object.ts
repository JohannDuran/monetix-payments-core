import { PAYMENT_MONEY_RULES } from './payment.constants';
import { InvalidPaymentAmountError, InvalidPaymentCurrencyError } from './payment.errors';

export class Money {
  public readonly amountCents: bigint;
  public readonly currency: string;

  private constructor(amountCents: bigint, currency: string) {
    this.amountCents = amountCents;
    this.currency = currency;
  }

  /**
   * Crea un Value Object `Money` validando centavos enteros positivos (`bigint`) y moneda ISO-4217.
   *
   * @param amountCents - Monto estrictamente positivo expresado en centavos enteros.
   * @param rawCurrency - Código de moneda de 3 letras (ej. `MXN`, `USD`).
   * @returns Instancia inmutable de `Money`.
   */
  public static create(amountCents: bigint, rawCurrency: string): Money {
    if (amountCents < PAYMENT_MONEY_RULES.MIN_AMOUNT_CENTS) {
      throw new InvalidPaymentAmountError();
    }

    const normalizedCurrency = rawCurrency.trim().toUpperCase();
    const isSupported = PAYMENT_MONEY_RULES.SUPPORTED_CURRENCIES.some(
      (currency) => currency === normalizedCurrency,
    );

    if (normalizedCurrency.length !== PAYMENT_MONEY_RULES.CURRENCY_LENGTH || !isSupported) {
      throw new InvalidPaymentCurrencyError();
    }

    return new Money(amountCents, normalizedCurrency);
  }
}
