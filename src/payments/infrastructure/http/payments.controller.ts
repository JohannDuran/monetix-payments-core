import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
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
import type { Response } from 'express';
import { TraceId } from '../../../common/trace/trace-id.decorator';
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
   * @param dto - Payload validado del cobro en centavos enteros estrictos.
   * @param idempotencyKey - Cabecera `Idempotency-Key` extraída y validada por `@IdempotencyKey()`.
   * @param traceId - Identificador de trazabilidad `x-trace-id` extraído por `@TraceId()`.
   * @param response - Objeto `Response` de Express en modo `passthrough`.
   * @returns Estado y datos de la orden de pago.
   */
  @Post()
  public async createPayment(
    @Body(StrictIntegerAmountPipe) dto: CreatePaymentDto,
    @IdempotencyKey() idempotencyKey: string,
    @TraceId() traceId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<PaymentOrderResponse> {
    try {
      const result = await this.createPaymentUseCase.execute({
        merchantId: dto.merchantId,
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
   * @param id - Identificador UUID de la orden de pago.
   * @returns Representación actual de la orden de pago.
   */
  @Get(PAYMENTS_HTTP_ROUTES.BY_ID)
  public async getPayment(
    @Param(PAYMENTS_HTTP_ROUTES.ID_PARAM, ParseUUIDPipe) id: string,
  ): Promise<PaymentOrderResponse> {
    const payment = await this.getPaymentQuery.execute(id);
    if (!payment) {
      throw new NotFoundException(PAYMENTS_HTTP_MESSAGES.PAYMENT_NOT_FOUND);
    }

    return payment;
  }
}
