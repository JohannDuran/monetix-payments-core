import { GetMerchantBalanceQuery } from '../src/settlement/application/get-merchant-balance.query';
import { SettlePaymentUseCase } from '../src/settlement/application/settle-payment.use-case';
import { SETTLEMENT_LOG_EVENTS } from '../src/settlement/application/settlement-application.constants';
import {
  type RawSettlementPaymentEvent,
  SettlementPaymentEvent,
} from '../src/settlement/domain/payment-status-changed.event';
import type {
  SettlementLogContext,
  SettlementLoggerPort,
} from '../src/settlement/domain/ports/settlement-logger.port';
import type {
  CreditMerchantAccountInput,
  CreditMerchantAccountResult,
  MerchantAccountBalance,
  SettlementRepositoryPort,
} from '../src/settlement/domain/ports/settlement-repository.port';
import {
  SETTLEMENT_EVENT_STATUS,
  SETTLEMENT_OUTCOMES,
} from '../src/settlement/domain/settlement.constants';
import {
  InvalidSettlementEventError,
  MerchantAccountNotFoundError,
} from '../src/settlement/domain/settlement.errors';
import {
  SETTLEMENT_TEST_AMOUNTS,
  SETTLEMENT_TEST_EVENT,
  SETTLEMENT_TEST_IDS,
} from './settlement.unit.constants';

interface RecordedLog {
  level: 'info' | 'warn' | 'error';
  event: string;
  context?: SettlementLogContext;
}

/**
 * Construye un evento crudo válido de prueba con sobreescrituras opcionales.
 *
 * @param overrides - Propiedades parciales para personalizar cada escenario de prueba.
 * @returns Evento crudo listo para `SettlementPaymentEvent.rehydrate` o `SettlePaymentUseCase`.
 */
function buildRawEvent(
  overrides: Partial<RawSettlementPaymentEvent> = {},
): RawSettlementPaymentEvent {
  return {
    eventId: SETTLEMENT_TEST_IDS.EVENT_ID,
    paymentId: SETTLEMENT_TEST_IDS.PAYMENT_ID,
    merchantId: SETTLEMENT_TEST_IDS.MERCHANT_ID,
    reference: SETTLEMENT_TEST_EVENT.REFERENCE,
    amountCents: SETTLEMENT_TEST_AMOUNTS.VALID_STRING,
    currency: SETTLEMENT_TEST_EVENT.CURRENCY,
    status: SETTLEMENT_EVENT_STATUS.APPROVED,
    occurredAt: SETTLEMENT_TEST_EVENT.OCCURRED_AT,
    traceId: SETTLEMENT_TEST_IDS.TRACE_ID,
    ...overrides,
  };
}

/**
 * Crea un repositorio en memoria que simula transacciones atómicas y deduplicación por `eventId`.
 *
 * @returns Repositorio falso en memoria y contador de acreditaciones reales.
 */
function createInMemorySettlementRepository(): {
  repository: SettlementRepositoryPort;
  getCreditCalls: () => number;
} {
  const processedEvents = new Set<string>();
  const balances = new Map<string, MerchantAccountBalance>([
    [
      SETTLEMENT_TEST_IDS.MERCHANT_ID,
      {
        accountId: SETTLEMENT_TEST_IDS.ACCOUNT_ID,
        merchantId: SETTLEMENT_TEST_IDS.MERCHANT_ID,
        code: SETTLEMENT_TEST_EVENT.ACCOUNT_CODE,
        name: SETTLEMENT_TEST_EVENT.ACCOUNT_NAME,
        currency: SETTLEMENT_TEST_EVENT.CURRENCY,
        availableCents: SETTLEMENT_TEST_AMOUNTS.INITIAL_BIGINT,
        pendingCents: SETTLEMENT_TEST_AMOUNTS.INITIAL_BIGINT,
        updatedAt: new Date(SETTLEMENT_TEST_EVENT.OCCURRED_AT),
      },
    ],
  ]);

  let creditCalls = 0;

  const repository: SettlementRepositoryPort = {
    async creditMerchantAccountAtomically(
      input: CreditMerchantAccountInput,
    ): Promise<CreditMerchantAccountResult> {
      creditCalls += 1;
      const account = balances.get(input.merchantId);
      if (!account) {
        throw new MerchantAccountNotFoundError();
      }

      if (processedEvents.has(input.eventId)) {
        return {
          credited: false,
          alreadyProcessed: true,
          accountId: account.accountId,
          newAvailableCents: account.availableCents,
        };
      }

      processedEvents.add(input.eventId);
      account.availableCents += input.amountCents;

      return {
        credited: true,
        alreadyProcessed: false,
        accountId: account.accountId,
        newAvailableCents: account.availableCents,
      };
    },

    async findMerchantBalances(merchantId: string): Promise<MerchantAccountBalance[]> {
      const account = balances.get(merchantId);
      return account ? [account] : [];
    },
  };

  return {
    repository,
    getCreditCalls: () => creditCalls,
  };
}

/**
 * Crea un logger en memoria para verificar la propagación de `traceId` y eventos de auditoría.
 *
 * @returns Logger falso y arreglo con todos los logs emitidos.
 */
function createSpyLogger(): { logger: SettlementLoggerPort; logs: RecordedLog[] } {
  const logs: RecordedLog[] = [];
  const logger: SettlementLoggerPort = {
    info: (event, context) => {
      logs.push({ level: 'info', event, context });
    },
    warn: (event, context) => {
      logs.push({ level: 'warn', event, context });
    },
    error: (event, context) => {
      logs.push({ level: 'error', event, context });
    },
  };
  return { logger, logs };
}

describe('Settlement Domain & Application (Unit)', () => {
  it('rechaza montos con decimales, monto cero y monedas no soportadas', () => {
    expect(() =>
      SettlementPaymentEvent.rehydrate(
        buildRawEvent({ amountCents: SETTLEMENT_TEST_AMOUNTS.INVALID_DECIMAL_STRING }),
      ),
    ).toThrow(InvalidSettlementEventError);

    expect(() =>
      SettlementPaymentEvent.rehydrate(
        buildRawEvent({ amountCents: SETTLEMENT_TEST_AMOUNTS.INVALID_ZERO_STRING }),
      ),
    ).toThrow(InvalidSettlementEventError);

    expect(() =>
      SettlementPaymentEvent.rehydrate(
        buildRawEvent({ currency: SETTLEMENT_TEST_EVENT.INVALID_CURRENCY }),
      ),
    ).toThrow(InvalidSettlementEventError);
  });

  it('acredita saldo al comercio en centavos BigInt y propaga traceId en logs', async () => {
    const { repository } = createInMemorySettlementRepository();
    const { logger, logs } = createSpyLogger();
    const useCase = new SettlePaymentUseCase(repository, logger);

    const output = await useCase.execute(buildRawEvent());

    expect(output.outcome).toBe(SETTLEMENT_OUTCOMES.CREDITED);
    expect(output.accountId).toBe(SETTLEMENT_TEST_IDS.ACCOUNT_ID);
    expect(output.newAvailableCents).toBe(SETTLEMENT_TEST_AMOUNTS.VALID_BIGINT);
    expect(logs).toHaveLength(1);
    expect(logs[0]?.event).toBe(SETTLEMENT_LOG_EVENTS.ACCOUNT_CREDITED);
    expect(logs[0]?.context?.traceId).toBe(SETTLEMENT_TEST_IDS.TRACE_ID);
  });

  it('ignora eventos duplicados con el mismo eventId sin acreditar dos veces', async () => {
    const { repository } = createInMemorySettlementRepository();
    const { logger } = createSpyLogger();
    const useCase = new SettlePaymentUseCase(repository, logger);

    const first = await useCase.execute(buildRawEvent());
    const second = await useCase.execute(buildRawEvent());

    expect(first.outcome).toBe(SETTLEMENT_OUTCOMES.CREDITED);
    expect(second.outcome).toBe(SETTLEMENT_OUTCOMES.DUPLICATE_IGNORED);
    expect(second.newAvailableCents).toBe(SETTLEMENT_TEST_AMOUNTS.VALID_BIGINT);
  });

  it('ignora eventos DECLINED y REVERSED sin invocar al repositorio', async () => {
    const { repository, getCreditCalls } = createInMemorySettlementRepository();
    const { logger } = createSpyLogger();
    const useCase = new SettlePaymentUseCase(repository, logger);

    const declined = await useCase.execute(
      buildRawEvent({ status: SETTLEMENT_EVENT_STATUS.DECLINED }),
    );
    const reversed = await useCase.execute(
      buildRawEvent({ status: SETTLEMENT_EVENT_STATUS.REVERSED }),
    );

    expect(declined.outcome).toBe(SETTLEMENT_OUTCOMES.NON_SETTLEABLE_IGNORED);
    expect(reversed.outcome).toBe(SETTLEMENT_OUTCOMES.NON_SETTLEABLE_IGNORED);
    expect(getCreditCalls()).toBe(0);
  });

  it('consulta el saldo actualizado en centavos enteros mediante GetMerchantBalanceQuery', async () => {
    const { repository } = createInMemorySettlementRepository();
    const { logger } = createSpyLogger();
    const settleUseCase = new SettlePaymentUseCase(repository, logger);
    const balanceQuery = new GetMerchantBalanceQuery(repository);

    await settleUseCase.execute(buildRawEvent());
    const response = await balanceQuery.execute(SETTLEMENT_TEST_IDS.MERCHANT_ID);

    expect(response.merchantId).toBe(SETTLEMENT_TEST_IDS.MERCHANT_ID);
    expect(response.accounts).toHaveLength(1);
    expect(response.accounts[0]?.availableCents).toBe(SETTLEMENT_TEST_AMOUNTS.VALID_STRING);
    expect(response.accounts[0]?.pendingCents).toBe('0');
  });

  it('lanza MerchantAccountNotFoundError al consultar saldo de un comercio sin cuentas', async () => {
    const { repository } = createInMemorySettlementRepository();
    const balanceQuery = new GetMerchantBalanceQuery(repository);

    await expect(balanceQuery.execute(SETTLEMENT_TEST_IDS.PAYMENT_ID)).rejects.toThrow(
      MerchantAccountNotFoundError,
    );
  });
});
