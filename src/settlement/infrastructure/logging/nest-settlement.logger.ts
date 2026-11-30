import { Injectable, Logger } from '@nestjs/common';
import { sanitizeForLogs } from '../../../common/pci-sanitizer';
import type {
  SettlementLogContext,
  SettlementLoggerPort,
} from '../../domain/ports/settlement-logger.port';
import { NEST_SETTLEMENT_LOGGER_CONFIG } from './nest-settlement.constants';

@Injectable()
export class NestSettlementLogger implements SettlementLoggerPort {
  private readonly logger = new Logger(NEST_SETTLEMENT_LOGGER_CONFIG.CONTEXT);

  /**
   * Registra un evento informativo sanitizado del módulo de liquidación.
   *
   * @param event - Nombre estructurado del evento de auditoría.
   * @param context - Metadatos contextuales incluyendo `traceId`.
   */
  public info(event: string, context?: SettlementLogContext): void {
    this.logger.log(JSON.stringify(sanitizeForLogs({ event, ...(context ?? {}) })));
  }

  /**
   * Registra una advertencia sanitizada del módulo de liquidación.
   *
   * @param event - Nombre estructurado del evento de advertencia.
   * @param context - Metadatos contextuales incluyendo `traceId`.
   */
  public warn(event: string, context?: SettlementLogContext): void {
    this.logger.warn(JSON.stringify(sanitizeForLogs({ event, ...(context ?? {}) })));
  }

  /**
   * Registra un error sanitizado del módulo de liquidación.
   *
   * @param event - Nombre estructurado del evento de error.
   * @param context - Metadatos contextuales incluyendo `traceId`.
   */
  public error(event: string, context?: SettlementLogContext): void {
    this.logger.error(JSON.stringify(sanitizeForLogs({ event, ...(context ?? {}) })));
  }
}
