import { Injectable, Logger } from '@nestjs/common';
import { sanitizeForLogs, sanitizeTextForLogs } from '../../../common/pci-sanitizer';
import type { PaymentLoggerPort } from '../../domain/ports/payment-logger.port';
import { NEST_PAYMENT_LOGGER_CONFIG } from './nest-payment.constants';

@Injectable()
export class NestPaymentLogger implements PaymentLoggerPort {
  private readonly logger = new Logger(NEST_PAYMENT_LOGGER_CONFIG.CONTEXT);

  /**
   * Formatea y sanitiza un mensaje de log junto con su contexto estructurado conforme a PCI-DSS.
   *
   * @param message - Mensaje principal del evento.
   * @param context - Metadatos opcionales asociados al evento.
   * @returns Cadena segura lista para emitirse por el logger de NestJS.
   */
  private formatPayload(message: string, context?: Record<string, unknown>): string {
    const safeMessage = sanitizeTextForLogs(message);
    if (!context) {
      return safeMessage;
    }

    return JSON.stringify(
      sanitizeForLogs({
        [NEST_PAYMENT_LOGGER_CONFIG.MESSAGE_KEY]: safeMessage,
        ...context,
      }),
    );
  }

  /**
   * Registra una advertencia estructurada y sanitizada (p. ej. degradación de caché Redis).
   *
   * @param message - Descripción de la advertencia.
   * @param context - Metadatos no sensibles del evento.
   */
  public warn(message: string, context?: Record<string, unknown>): void {
    this.logger.warn(this.formatPayload(message, context));
  }

  /**
   * Registra un error operativo estructurado y sanitizado.
   *
   * @param message - Descripción del error.
   * @param context - Metadatos no sensibles del evento.
   */
  public error(message: string, context?: Record<string, unknown>): void {
    this.logger.error(this.formatPayload(message, context));
  }
}
