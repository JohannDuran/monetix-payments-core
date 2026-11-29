export interface SettlementLogContext {
  traceId?: string;
  eventId?: string;
  paymentId?: string;
  merchantId?: string;
  accountId?: string;
  outcome?: string;
  reason?: string;
}

export interface SettlementLoggerPort {
  info(event: string, context?: SettlementLogContext): void;
  warn(event: string, context?: SettlementLogContext): void;
  error(event: string, context?: SettlementLogContext): void;
}
