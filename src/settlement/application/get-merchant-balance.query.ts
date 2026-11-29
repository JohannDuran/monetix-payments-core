import type { SettlementRepositoryPort } from '../domain/ports/settlement-repository.port';
import { MerchantAccountNotFoundError } from '../domain/settlement.errors';

export interface MerchantAccountBalanceDto {
  accountId: string;
  code: string;
  name: string;
  currency: string;
  availableCents: string;
  pendingCents: string;
  updatedAt: string;
}

export interface MerchantBalanceResponse {
  merchantId: string;
  accounts: MerchantAccountBalanceDto[];
}

export class GetMerchantBalanceQuery {
  /**
   * Inicializa la consulta CQRS de saldos con el puerto de repositorio de liquidación.
   *
   * @param settlementRepository - Puerto de lectura de cuentas y saldos del comercio.
   */
  constructor(private readonly settlementRepository: SettlementRepositoryPort) {}

  /**
   * Obtiene los saldos disponibles y pendientes en centavos enteros de un comercio.
   *
   * @param merchantId - UUID del comercio a consultar.
   * @returns Respuesta serializable con todas las cuentas y saldos del comercio.
   */
  public async execute(merchantId: string): Promise<MerchantBalanceResponse> {
    const accounts = await this.settlementRepository.findMerchantBalances(merchantId);

    if (accounts.length === 0) {
      throw new MerchantAccountNotFoundError();
    }

    return {
      merchantId,
      accounts: accounts.map((account) => ({
        accountId: account.accountId,
        code: account.code,
        name: account.name,
        currency: account.currency,
        availableCents: account.availableCents.toString(),
        pendingCents: account.pendingCents.toString(),
        updatedAt: account.updatedAt.toISOString(),
      })),
    };
  }
}
