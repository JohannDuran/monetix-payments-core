import {
  SETTLEMENT_ERROR_MESSAGES,
  SETTLEMENT_EVENT_STATUS,
  SETTLEMENT_MONEY_RULES,
  type SettlementEventStatus,
} from './settlement.constants';
import { InvalidSettlementEventError } from './settlement.errors';

export interface RawSettlementPaymentEvent {
  eventId: string;
  paymentId: string;
  merchantId: string;
  reference: string;
  amountCents: string;
  currency: string;
  status: string;
  occurredAt: string;
  traceId?: string;
}

export interface SettlementPaymentEventProps {
  readonly eventId: string;
  readonly paymentId: string;
  readonly merchantId: string;
  readonly reference: string;
  readonly amountCents: bigint;
  readonly currency: string;
  readonly status: SettlementEventStatus;
  readonly occurredAt: string;
  readonly traceId?: string;
}

const VALID_STATUSES: ReadonlySet<string> = new Set(Object.values(SETTLEMENT_EVENT_STATUS));

/**
 * Valida que una cadena obligatoria del evento no sea vacía tras recortar espacios.
 *
 * @param value - Valor recibido en el evento.
 * @returns Cadena recortada válida.
 */
function requireNonEmptyString(value: string): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) {
    throw new InvalidSettlementEventError(SETTLEMENT_ERROR_MESSAGES.INVALID_EVENT_PAYLOAD);
  }
  return trimmed;
}

/**
 * Convierte el campo `amountCents` del evento en `BigInt` estricto validando formato entero positivo.
 *
 * @param rawAmount - Representación textual en centavos enteros.
 * @returns Monto en centavos como `BigInt` positivo.
 */
function parseStrictAmountCents(rawAmount: string): bigint {
  const trimmed = typeof rawAmount === 'string' ? rawAmount.trim() : '';
  if (!SETTLEMENT_MONEY_RULES.STRICT_INTEGER_PATTERN.test(trimmed)) {
    throw new InvalidSettlementEventError(SETTLEMENT_ERROR_MESSAGES.INVALID_EVENT_AMOUNT);
  }

  const cents = BigInt(trimmed);
  if (cents < SETTLEMENT_MONEY_RULES.MIN_AMOUNT_CENTS) {
    throw new InvalidSettlementEventError(SETTLEMENT_ERROR_MESSAGES.INVALID_EVENT_AMOUNT);
  }

  return cents;
}

export class SettlementPaymentEvent {
  public readonly eventId: string;
  public readonly paymentId: string;
  public readonly merchantId: string;
  public readonly reference: string;
  public readonly amountCents: bigint;
  public readonly currency: string;
  public readonly status: SettlementEventStatus;
  public readonly occurredAt: string;
  public readonly traceId?: string;

  /**
   * Construye una instancia validada del evento de cambio de estado de pago.
   *
   * @param props - Propiedades ya validadas por `rehydrate`.
   */
  private constructor(props: SettlementPaymentEventProps) {
    this.eventId = props.eventId;
    this.paymentId = props.paymentId;
    this.merchantId = props.merchantId;
    this.reference = props.reference;
    this.amountCents = props.amountCents;
    this.currency = props.currency;
    this.status = props.status;
    this.occurredAt = props.occurredAt;
    this.traceId = props.traceId;
  }

  /**
   * Rehidrata y valida un evento crudo `payment.status-changed` en un modelo de dominio inmutable.
   *
   * @param raw - Carga cruda deserializada desde el broker de mensajería.
   * @returns Instancia validada de `SettlementPaymentEvent`.
   */
  public static rehydrate(raw: RawSettlementPaymentEvent): SettlementPaymentEvent {
    const eventId = requireNonEmptyString(raw.eventId);
    const paymentId = requireNonEmptyString(raw.paymentId);
    const merchantId = requireNonEmptyString(raw.merchantId);
    const reference = requireNonEmptyString(raw.reference);
    const occurredAt = requireNonEmptyString(raw.occurredAt);
    const amountCents = parseStrictAmountCents(raw.amountCents);

    const currency = typeof raw.currency === 'string' ? raw.currency.trim().toUpperCase() : '';
    const supportedCurrencies: readonly string[] = SETTLEMENT_MONEY_RULES.SUPPORTED_CURRENCIES;
    if (
      currency.length !== SETTLEMENT_MONEY_RULES.CURRENCY_LENGTH ||
      !supportedCurrencies.includes(currency)
    ) {
      throw new InvalidSettlementEventError(SETTLEMENT_ERROR_MESSAGES.INVALID_EVENT_CURRENCY);
    }

    const status = typeof raw.status === 'string' ? raw.status.trim().toUpperCase() : '';
    if (!VALID_STATUSES.has(status)) {
      throw new InvalidSettlementEventError(SETTLEMENT_ERROR_MESSAGES.INVALID_EVENT_STATUS);
    }

    const normalizedTraceId =
      typeof raw.traceId === 'string' && raw.traceId.trim().length > 0
        ? raw.traceId.trim()
        : undefined;

    return new SettlementPaymentEvent({
      eventId,
      paymentId,
      merchantId,
      reference,
      amountCents,
      currency,
      status: status as SettlementEventStatus,
      occurredAt,
      traceId: normalizedTraceId,
    });
  }

  /**
   * Determina si el evento representa un pago aprobado elegible para acreditar saldo al comercio.
   *
   * @returns `true` únicamente cuando el estado es `APPROVED`.
   */
  public isApproved(): boolean {
    return this.status === SETTLEMENT_EVENT_STATUS.APPROVED;
  }
}
