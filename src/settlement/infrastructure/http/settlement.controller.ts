import { Controller, Get, Inject, NotFoundException, Param, ParseUUIDPipe } from '@nestjs/common';
import {
  GetMerchantBalanceQuery,
  type MerchantBalanceResponse,
} from '../../application/get-merchant-balance.query';
import { MerchantAccountNotFoundError } from '../../domain/settlement.errors';
import { SETTLEMENT_HTTP_ROUTES } from './settlement-http.constants';

@Controller(SETTLEMENT_HTTP_ROUTES.BASE)
export class SettlementController {
  /**
   * Inicializa el controlador HTTP de consultas de saldo de comercios.
   *
   * @param getMerchantBalanceQuery - Query CQRS para lectura de saldos en centavos enteros.
   */
  constructor(
    @Inject(GetMerchantBalanceQuery)
    private readonly getMerchantBalanceQuery: GetMerchantBalanceQuery,
  ) {}

  /**
   * Consulta los saldos disponibles y pendientes en centavos enteros de un comercio (`GET /v1/merchants/:merchantId/balance`).
   *
   * @param merchantId - Identificador UUID del comercio validado por `ParseUUIDPipe`.
   * @returns Cuentas y saldos actuales del comercio.
   */
  @Get(SETTLEMENT_HTTP_ROUTES.BALANCE)
  public async getMerchantBalance(
    @Param(SETTLEMENT_HTTP_ROUTES.MERCHANT_ID_PARAM, ParseUUIDPipe) merchantId: string,
  ): Promise<MerchantBalanceResponse> {
    try {
      return await this.getMerchantBalanceQuery.execute(merchantId);
    } catch (error: unknown) {
      if (error instanceof MerchantAccountNotFoundError) {
        throw new NotFoundException(error.message);
      }
      throw error;
    }
  }
}
