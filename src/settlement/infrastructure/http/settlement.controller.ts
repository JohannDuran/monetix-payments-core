import { Controller, Get, Inject, NotFoundException, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { OPENAPI_TAGS } from '../../../docs/openapi.constants';
import {
  GetMerchantBalanceQuery,
  type MerchantBalanceResponse,
} from '../../application/get-merchant-balance.query';
import { MerchantAccountNotFoundError } from '../../domain/settlement.errors';
import { SETTLEMENT_HTTP_ROUTES } from './settlement-http.constants';

@ApiTags(OPENAPI_TAGS.SETTLEMENT.NAME)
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
  @ApiOperation({
    summary: 'Consultar saldo acreditado de un comercio (CQRS)',
    description:
      'Devuelve las cuentas del comercio con saldos `availableCents` y `pendingCents` en centavos enteros acreditados por el consumidor Kafka de liquidación.',
  })
  @ApiParam({
    name: SETTLEMENT_HTTP_ROUTES.MERCHANT_ID_PARAM,
    description: 'UUID del comercio.',
    example: '22222222-2222-4222-8222-222222222222',
  })
  @ApiHeader({
    name: 'x-trace-id',
    required: false,
    description: 'Identificador opcional de trazabilidad distribuida.',
    example: 'trace-balance-001',
  })
  @ApiResponse({ status: 200, description: 'Cuentas y saldos en centavos enteros.' })
  @ApiResponse({ status: 400, description: 'merchantId no es un UUID válido.' })
  @ApiResponse({ status: 404, description: 'El comercio no tiene cuentas registradas.' })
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
