import {
  type RawSettlementPaymentEvent,
  SettlementPaymentEvent,
} from '../domain/payment-status-changed.event';
import type { SettlementLoggerPort } from '../domain/ports/settlement-logger.port';
import type { SettlementRepositoryPort } from '../domain/ports/settlement-repository.port';
import { SETTLEMENT_OUTCOMES, type SettlementOutcome } from '../domain/settlement.constants';
import { SETTLEMENT_LOG_EVENTS } from './settlement-application.constants';

export interface SettlePaymentOutput {
  outcome: SettlementOutcome;
  accountId: string | null;
  newAvailableCents: bigint | null;
}

export class SettlePaymentUseCase {
  /**
   * Inicializa el caso de uso de liquidación con sus puertos desacoplados.
   *
   * @param settlementRepository - Puerto de persistencia atómica de saldos y ledger.
   * @param logger - Puerto de logging estructurado con trazabilidad `traceId`.
   */
  constructor(
    private readonly settlementRepository: SettlementRepositoryPort,
    private readonly logger: SettlementLoggerPort,
  ) {}

  /**
   * Procesa un evento `payment.status-changed` acreditando el saldo del comercio de forma idempotente.
   *
   * @param rawEvent - Carga cruda del evento recibido desde el broker de mensajería.
   * @returns Resultado de liquidación (`CREDITED`, `DUPLICATE_IGNORED` o `NON_SETTLEABLE_IGNORED`).
   */
  public async execute(rawEvent: RawSettlementPaymentEvent): Promise<SettlePaymentOutput> {
    const event = SettlementPaymentEvent.rehydrate(rawEvent);

    if (!event.isApproved()) {
      this.logger.info(SETTLEMENT_LOG_EVENTS.NON_SETTLEABLE_IGNORED, {
        traceId: event.traceId,
        eventId: event.eventId,
        paymentId: event.paymentId,
        merchantId: event.merchantId,
        outcome: SETTLEMENT_OUTCOMES.NON_SETTLEABLE_IGNORED,
      });

      return {
        outcome: SETTLEMENT_OUTCOMES.NON_SETTLEABLE_IGNORED,
        accountId: null,
        newAvailableCents: null,
      };
    }

    const result = await this.settlementRepository.creditMerchantAccountAtomically({
      eventId: event.eventId,
      paymentId: event.paymentId,
      merchantId: event.merchantId,
      currency: event.currency,
      amountCents: event.amountCents,
      reference: event.reference,
    });

    if (result.alreadyProcessed) {
      this.logger.warn(SETTLEMENT_LOG_EVENTS.DUPLICATE_EVENT_IGNORED, {
        traceId: event.traceId,
        eventId: event.eventId,
        paymentId: event.paymentId,
        merchantId: event.merchantId,
        accountId: result.accountId ?? undefined,
        outcome: SETTLEMENT_OUTCOMES.DUPLICATE_IGNORED,
      });

      return {
        outcome: SETTLEMENT_OUTCOMES.DUPLICATE_IGNORED,
        accountId: result.accountId,
        newAvailableCents: result.newAvailableCents,
      };
    }

    this.logger.info(SETTLEMENT_LOG_EVENTS.ACCOUNT_CREDITED, {
      traceId: event.traceId,
      eventId: event.eventId,
      paymentId: event.paymentId,
      merchantId: event.merchantId,
      accountId: result.accountId ?? undefined,
      outcome: SETTLEMENT_OUTCOMES.CREDITED,
    });

    return {
      outcome: SETTLEMENT_OUTCOMES.CREDITED,
      accountId: result.accountId,
      newAvailableCents: result.newAvailableCents,
    };
  }
}
