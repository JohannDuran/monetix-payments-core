import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { AUTH_HTTP, AUTH_HTTP_MESSAGES } from '../../../common/auth/auth.constants';
import { AuthenticatedMerchantId } from '../../../common/auth/authenticated-merchant.decorator';
import { TraceId } from '../../../common/trace/trace-id.decorator';
import { OPENAPI_TAGS } from '../../../docs/openapi.constants';
import { CreatePaymentUseCase } from '../../application/create-payment.use-case';
import { GetPaymentQuery } from '../../application/get-payment.query';
import type { PaymentOrderResponse } from '../../application/payment-response.mapper';
import {
  IdempotencyConflictError,
  InvalidCardTokenError,
  InvalidPaymentAmountError,
  InvalidPaymentCurrencyError,
  MerchantNotFoundError,
  PaymentInProgressError,
} from '../../domain/payment.errors';
import { CreatePaymentDto } from './create-payment.dto';
import { IdempotencyKey } from './idempotency-key.decorator';
import {
  PAYMENTS_HTTP_HEADERS,
  PAYMENTS_HTTP_MESSAGES,
  PAYMENTS_HTTP_ROUTES,
} from './payments-http.constants';
import { StrictIntegerAmountPipe } from './strict-integer-amount.pipe';

/**
 * Traduce errores puros de dominio a excepciones HTTP con los códigos exactos del contrato REST.
 *
 * @param error - Excepción lanzada por la capa de dominio o aplicación.
 * @returns Excepción HTTP o relanza el error original si es inesperado (500).
 */
function mapDomainErrorToHttp(error: unknown): never {
  if (error instanceof IdempotencyConflictError) {
    throw new UnprocessableEntityException(error.message);
  }

  if (
    error instanceof InvalidCardTokenError ||
    error instanceof InvalidPaymentAmountError ||
    error instanceof InvalidPaymentCurrencyError
  ) {
    throw new BadRequestException(error.message);
  }

  if (error instanceof MerchantNotFoundError) {
    throw new NotFoundException(error.message);
  }

  if (error instanceof PaymentInProgressError) {
    throw new ConflictException(error.message);
  }

  throw error;
}

@ApiTags(OPENAPI_TAGS.PAYMENTS.NAME)
@ApiBearerAuth(AUTH_HTTP.OPENAPI_SCHEME_NAME)
@ApiResponse({ status: 401, description: 'Falta el bearer token o es inválido / expiró.' })
@Controller(PAYMENTS_HTTP_ROUTES.BASE)
export class PaymentsController {
  constructor(
    @Inject(CreatePaymentUseCase) private readonly createPaymentUseCase: CreatePaymentUseCase,
    @Inject(GetPaymentQuery) private readonly getPaymentQuery: GetPaymentQuery,
  ) {}

  /**
   * Registra y procesa un cobro idempotente (`POST /v1/payments`) exigiendo `Idempotency-Key`.
   *
   * - `201 Created`: cobro procesado por primera vez.
   * - `200 OK` + `X-Idempotency-Replayed: true`: respuesta original reproducida sin volver a cobrar.
   * - `422 Unprocessable Entity`: misma llave repetida con cuerpo distinto.
   *
   * - `403 Forbidden`: el `merchantId` del body no coincide con el `sub` del JWT.
   *
   * @param dto - Payload validado del cobro en centavos enteros estrictos.
   * @param authenticatedMerchantId - UUID del comercio tomado del `sub` del JWT.
   * @param idempotencyKey - Cabecera `Idempotency-Key` extraída y validada por `@IdempotencyKey()`.
   * @param traceId - Identificador de trazabilidad `x-trace-id` extraído por `@TraceId()`.
   * @param response - Objeto `Response` de Express en modo `passthrough`.
   * @returns Estado y datos de la orden de pago.
   */
  @Post()
  @ApiOperation({
    summary: 'Crear y procesar un cobro idempotente',
    description:
      'Procesa un cobro en centavos enteros con idempotencia en 2 niveles (Redis + PostgreSQL), timeout de 5s en adquirente, reverso asíncrono vía BullMQ y publicación de evento Kafka `payment.status-changed`.',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'Llave única de idempotencia generada por el comercio para evitar doble cobro.',
    example: 'idem-demo-001',
  })
  @ApiHeader({
    name: 'x-trace-id',
    required: false,
    description:
      'Identificador opcional de trazabilidad distribuida (se genera UUIDv4 si se omite).',
    example: 'trace-demo-001',
  })
  @ApiResponse({
    status: 201,
    description: 'Cobro procesado por primera vez (APPROVED, DECLINED o PENDING_REVERSAL).',
  })
  @ApiResponse({
    status: 200,
    description:
      'Respuesta original reproducida por idempotencia (header X-Idempotency-Replayed: true).',
  })
  @ApiResponse({
    status: 400,
    description:
      'Payload inválido, monto decimal (ej. 250.00), falta Idempotency-Key o campo no permitido.',
  })
  @ApiResponse({
    status: 403,
    description: 'El merchantId del body no corresponde al comercio del token.',
  })
  @ApiResponse({ status: 404, description: 'El comercio no existe o está inactivo.' })
  @ApiResponse({
    status: 409,
    description: 'Existe otro cobro concurrente en curso con la misma Idempotency-Key.',
  })
  @ApiResponse({
    status: 422,
    description: 'Misma Idempotency-Key reutilizada con un payload distinto.',
  })
  public async createPayment(
    @Body(StrictIntegerAmountPipe) dto: CreatePaymentDto,
    @AuthenticatedMerchantId() authenticatedMerchantId: string,
    @IdempotencyKey() idempotencyKey: string,
    @TraceId() traceId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<PaymentOrderResponse> {
    if (dto.merchantId !== authenticatedMerchantId) {
      throw new ForbiddenException(AUTH_HTTP_MESSAGES.MERCHANT_MISMATCH);
    }

    try {
      const result = await this.createPaymentUseCase.execute({
        merchantId: authenticatedMerchantId,
        idempotencyKey,
        amountCents: BigInt(dto.amount),
        currency: dto.currency,
        reference: dto.reference,
        cardToken: dto.cardToken,
        traceId,
      });

      if (result.replayed) {
        response.setHeader(
          PAYMENTS_HTTP_HEADERS.IDEMPOTENCY_REPLAYED,
          PAYMENTS_HTTP_HEADERS.REPLAYED_TRUE,
        );
        response.status(HttpStatus.OK);
      } else {
        response.status(HttpStatus.CREATED);
      }

      return result.payment;
    } catch (error: unknown) {
      mapDomainErrorToHttp(error);
    }
  }

  /**
   * Consulta una orden de pago existente por su UUID (`GET /v1/payments/:id`).
   *
   * Solo devuelve pagos del comercio autenticado; los de otros comercios responden `404`
   * para no revelar que existen.
   *
   * @param id - Identificador UUID de la orden de pago.
   * @param authenticatedMerchantId - UUID del comercio tomado del `sub` del JWT.
   * @returns Representación actual de la orden de pago.
   */
  @Get(PAYMENTS_HTTP_ROUTES.BY_ID)
  @ApiOperation({
    summary: 'Consultar el estado actual de una orden de pago',
    description:
      'Obtiene el estado actualizado de un pago (útil para verificar la transición PENDING_REVERSAL → REVERSED).',
  })
  @ApiParam({
    name: PAYMENTS_HTTP_ROUTES.ID_PARAM,
    description: 'UUID de la orden de pago.',
    example: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  })
  @ApiResponse({ status: 200, description: 'Orden de pago encontrada.' })
  @ApiResponse({ status: 400, description: 'El parámetro id no es un UUID válido.' })
  @ApiResponse({ status: 404, description: 'Orden de pago no encontrada.' })
  public async getPayment(
    @Param(PAYMENTS_HTTP_ROUTES.ID_PARAM, ParseUUIDPipe) id: string,
    @AuthenticatedMerchantId() authenticatedMerchantId: string,
  ): Promise<PaymentOrderResponse> {
    const payment = await this.getPaymentQuery.execute(id);
    if (!payment || payment.merchantId !== authenticatedMerchantId) {
      throw new NotFoundException(PAYMENTS_HTTP_MESSAGES.PAYMENT_NOT_FOUND);
    }

    return payment;
  }
}
