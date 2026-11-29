import * as crypto from 'node:crypto';
import { PAYMENT_HASH_CONFIG } from './payment.constants';

export interface CanonicalPaymentPayload {
  merchantId: string;
  amountCents: bigint;
  currency: string;
  reference: string;
  cardToken: string;
}

/**
 * Calcula un hash SHA-256 canónico del payload de cobro para detectar conflictos de idempotencia (HTTP 422).
 *
 * @param payload - Campos normalizados de la solicitud de pago.
 * @returns Digest hexadecimal de 64 caracteres.
 */
export function computePaymentRequestHash(payload: CanonicalPaymentPayload): string {
  const canonicalJson = JSON.stringify({
    merchantId: payload.merchantId.trim(),
    amountCents: payload.amountCents.toString(),
    currency: payload.currency.trim().toUpperCase(),
    reference: payload.reference.trim(),
    cardToken: payload.cardToken.trim(),
  });

  return crypto
    .createHash(PAYMENT_HASH_CONFIG.ALGORITHM)
    .update(canonicalJson)
    .digest(PAYMENT_HASH_CONFIG.ENCODING);
}
