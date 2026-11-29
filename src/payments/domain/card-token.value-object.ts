import { PAYMENT_CARD_TOKEN_RULES } from './payment.constants';
import { InvalidCardTokenError } from './payment.errors';

export class CardToken {
  public readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  /**
   * Valida que el token recibido sea un identificador opaco (`tok_...`) y nunca un número de tarjeta.
   *
   * @param rawToken - Token de tarjeta enviado por el cliente.
   * @returns Instancia inmutable de `CardToken`.
   */
  public static create(rawToken: string): CardToken {
    const normalized = rawToken.trim();

    if (
      normalized.length < PAYMENT_CARD_TOKEN_RULES.MIN_LENGTH ||
      normalized.length > PAYMENT_CARD_TOKEN_RULES.MAX_LENGTH ||
      !PAYMENT_CARD_TOKEN_RULES.ALLOWED_PATTERN.test(normalized) ||
      PAYMENT_CARD_TOKEN_RULES.PAN_LIKE_PATTERN.test(normalized)
    ) {
      throw new InvalidCardTokenError();
    }

    return new CardToken(normalized);
  }
}
