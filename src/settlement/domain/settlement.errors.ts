import { SETTLEMENT_ERROR_CODES, SETTLEMENT_ERROR_MESSAGES } from './settlement.constants';

export class SettlementDomainError extends Error {
  public readonly code: string;

  /**
   * Crea un error de dominio del módulo de liquidación con código semántico.
   *
   * @param code - Código identificador del error de dominio.
   * @param message - Descripción segura del error.
   */
  constructor(code: string, message: string) {
    super(message);
    this.name = new.target.name;
    this.code = code;
  }
}

export class InvalidSettlementEventError extends SettlementDomainError {
  /**
   * Crea un error indicando que el evento `payment.status-changed` recibido es inválido.
   *
   * @param message - Motivo detallado y sanitizado de la validación fallida.
   */
  constructor(message: string = SETTLEMENT_ERROR_MESSAGES.INVALID_EVENT_PAYLOAD) {
    super(SETTLEMENT_ERROR_CODES.INVALID_EVENT, message);
  }
}

export class MerchantAccountNotFoundError extends SettlementDomainError {
  /**
   * Crea un error indicando que no existe una cuenta de liquidación para el comercio.
   *
   * @param message - Mensaje seguro sin exponer información interna de persistencia.
   */
  constructor(message: string = SETTLEMENT_ERROR_MESSAGES.MERCHANT_ACCOUNT_NOT_FOUND) {
    super(SETTLEMENT_ERROR_CODES.MERCHANT_ACCOUNT_NOT_FOUND, message);
  }
}
