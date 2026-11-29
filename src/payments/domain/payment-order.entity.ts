import { CardToken } from './card-token.value-object';
import { Money } from './money.value-object';
import {
  DOMAIN_PAYMENT_STATUS,
  type DomainPaymentStatus,
  PAYMENT_PUBLISHABLE_STATUSES,
  PAYMENT_STATUS_TRANSITIONS,
} from './payment.constants';
import { InvalidPaymentStateTransitionError } from './payment.errors';

export interface CreatePaymentOrderParams {
  id: string;
  merchantId: string;
  idempotencyKey: string;
  requestHash: string;
  reference: string;
  amountCents: bigint;
  currency: string;
  cardToken: string;
  createdAt?: Date;
}

export interface PaymentOrderSnapshot {
  id: string;
  merchantId: string;
  idempotencyKey: string;
  requestHash: string;
  reference: string;
  amountCents: bigint;
  currency: string;
  cardToken: string;
  status: DomainPaymentStatus;
  acquirerTxId: string | null;
  failureReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export class PaymentOrder {
  public readonly id: string;
  public readonly merchantId: string;
  public readonly idempotencyKey: string;
  public readonly requestHash: string;
  public readonly reference: string;
  public readonly money: Money;
  public readonly cardToken: CardToken;
  private _status: DomainPaymentStatus;
  private _acquirerTxId: string | null;
  private _failureReason: string | null;
  public readonly createdAt: Date;
  private _updatedAt: Date;

  private constructor(params: {
    id: string;
    merchantId: string;
    idempotencyKey: string;
    requestHash: string;
    reference: string;
    money: Money;
    cardToken: CardToken;
    status: DomainPaymentStatus;
    acquirerTxId: string | null;
    failureReason: string | null;
    createdAt: Date;
    updatedAt: Date;
  }) {
    this.id = params.id;
    this.merchantId = params.merchantId;
    this.idempotencyKey = params.idempotencyKey;
    this.requestHash = params.requestHash;
    this.reference = params.reference;
    this.money = params.money;
    this.cardToken = params.cardToken;
    this._status = params.status;
    this._acquirerTxId = params.acquirerTxId;
    this._failureReason = params.failureReason;
    this.createdAt = params.createdAt;
    this._updatedAt = params.updatedAt;
  }

  /**
   * Crea una nueva orden de pago en estado inicial `PENDING` validando sus invariantes de dominio.
   *
   * @param params - Datos de creación de la orden de pago.
   * @returns Nueva instancia de `PaymentOrder`.
   */
  public static create(params: CreatePaymentOrderParams): PaymentOrder {
    const money = Money.create(params.amountCents, params.currency);
    const cardToken = CardToken.create(params.cardToken);
    const now = params.createdAt ?? new Date();

    return new PaymentOrder({
      id: params.id,
      merchantId: params.merchantId.trim(),
      idempotencyKey: params.idempotencyKey.trim(),
      requestHash: params.requestHash,
      reference: params.reference.trim(),
      money,
      cardToken,
      status: DOMAIN_PAYMENT_STATUS.PENDING,
      acquirerTxId: null,
      failureReason: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  /**
   * Reconstruye una entidad `PaymentOrder` a partir de un snapshot persistido en base de datos.
   *
   * @param snapshot - Estado completo leído desde el repositorio.
   * @returns Instancia hidratada de `PaymentOrder`.
   */
  public static rehydrate(snapshot: PaymentOrderSnapshot): PaymentOrder {
    return new PaymentOrder({
      id: snapshot.id,
      merchantId: snapshot.merchantId,
      idempotencyKey: snapshot.idempotencyKey,
      requestHash: snapshot.requestHash,
      reference: snapshot.reference,
      money: Money.create(snapshot.amountCents, snapshot.currency),
      cardToken: CardToken.create(snapshot.cardToken),
      status: snapshot.status,
      acquirerTxId: snapshot.acquirerTxId,
      failureReason: snapshot.failureReason,
      createdAt: snapshot.createdAt,
      updatedAt: snapshot.updatedAt,
    });
  }

  public get status(): DomainPaymentStatus {
    return this._status;
  }

  public get acquirerTxId(): string | null {
    return this._acquirerTxId;
  }

  public get failureReason(): string | null {
    return this._failureReason;
  }

  public get updatedAt(): Date {
    return this._updatedAt;
  }

  /**
   * Valida si la transición hacia el estado destino está permitida por la máquina de estados.
   *
   * @param nextStatus - Estado objetivo al que se intenta transicionar.
   */
  private assertTransition(nextStatus: DomainPaymentStatus): void {
    const allowedTargets = PAYMENT_STATUS_TRANSITIONS[this._status];
    if (!allowedTargets.includes(nextStatus)) {
      throw new InvalidPaymentStateTransitionError(this._status, nextStatus);
    }
  }

  /**
   * Transiciona la orden a `APPROVED` registrando el identificador de transacción del adquirente.
   *
   * @param acquirerTxId - Identificador de autorización emitido por el adquirente.
   * @param at - Marca de tiempo opcional de la transición.
   */
  public approve(acquirerTxId: string, at: Date = new Date()): void {
    this.assertTransition(DOMAIN_PAYMENT_STATUS.APPROVED);
    this._status = DOMAIN_PAYMENT_STATUS.APPROVED;
    this._acquirerTxId = acquirerTxId;
    this._failureReason = null;
    this._updatedAt = at;
  }

  /**
   * Transiciona la orden a `DECLINED` registrando el motivo de rechazo no sensible.
   *
   * @param reason - Código o descripción de rechazo devuelta por el adquirente.
   * @param acquirerTxId - Identificador opcional del intento en el adquirente.
   * @param at - Marca de tiempo opcional de la transición.
   */
  public decline(reason: string, acquirerTxId: string | null = null, at: Date = new Date()): void {
    this.assertTransition(DOMAIN_PAYMENT_STATUS.DECLINED);
    this._status = DOMAIN_PAYMENT_STATUS.DECLINED;
    this._acquirerTxId = acquirerTxId;
    this._failureReason = reason;
    this._updatedAt = at;
  }

  /**
   * Marca la orden como `PENDING_REVERSAL` tras un timeout del adquirente para agendar reverso.
   *
   * @param reason - Descripción del timeout ocurrido.
   * @param at - Marca de tiempo opcional de la transición.
   */
  public markPendingReversal(reason: string, at: Date = new Date()): void {
    this.assertTransition(DOMAIN_PAYMENT_STATUS.PENDING_REVERSAL);
    this._status = DOMAIN_PAYMENT_STATUS.PENDING_REVERSAL;
    this._failureReason = reason;
    this._updatedAt = at;
  }

  /**
   * Completa el reverso agendado pasando la orden de `PENDING_REVERSAL` a `REVERSED`.
   *
   * @param acquirerReversalId - Identificador opcional del reverso emitido por el adquirente.
   * @param at - Marca de tiempo opcional de la transición.
   */
  public markReversed(acquirerReversalId: string | null = null, at: Date = new Date()): void {
    this.assertTransition(DOMAIN_PAYMENT_STATUS.REVERSED);
    this._status = DOMAIN_PAYMENT_STATUS.REVERSED;
    if (acquirerReversalId) {
      this._acquirerTxId = acquirerReversalId;
    }
    this._updatedAt = at;
  }

  /**
   * Indica si el estado actual debe disparar la publicación del evento `payment.status-changed`.
   *
   * @returns `true` para `APPROVED`, `DECLINED` o `REVERSED`.
   */
  public shouldPublishStatusChangedEvent(): boolean {
    return PAYMENT_PUBLISHABLE_STATUSES.has(this._status);
  }

  /**
   * Serializa el estado actual de la entidad en un snapshot plano inmutable para persistencia.
   *
   * @returns Snapshot con todos los atributos de dominio.
   */
  public toSnapshot(): PaymentOrderSnapshot {
    return {
      id: this.id,
      merchantId: this.merchantId,
      idempotencyKey: this.idempotencyKey,
      requestHash: this.requestHash,
      reference: this.reference,
      amountCents: this.money.amountCents,
      currency: this.money.currency,
      cardToken: this.cardToken.value,
      status: this._status,
      acquirerTxId: this._acquirerTxId,
      failureReason: this._failureReason,
      createdAt: this.createdAt,
      updatedAt: this._updatedAt,
    };
  }
}
