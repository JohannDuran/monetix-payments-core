import type { PaymentRepositoryPort } from '../domain/ports/payment-repository.port';
import { type PaymentOrderResponse, toPaymentOrderResponse } from './payment-response.mapper';

export class GetPaymentQuery {
  constructor(private readonly paymentRepository: PaymentRepositoryPort) {}

  /**
   * Consulta el estado actual de una orden de pago por su identificador UUID (lado Query de CQRS).
   *
   * @param paymentId - Identificador UUID de la orden de pago.
   * @returns Respuesta estructurada de la orden o `null` si no existe.
   */
  public async execute(paymentId: string): Promise<PaymentOrderResponse | null> {
    const stored = await this.paymentRepository.findById(paymentId);
    if (!stored) {
      return null;
    }

    return toPaymentOrderResponse(stored.order);
  }
}
