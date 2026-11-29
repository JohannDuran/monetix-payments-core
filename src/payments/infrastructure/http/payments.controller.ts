import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  type RawBodyRequest,
  Req,
  Res,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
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
import {
  PAYMENTS_DTO_RULES,
  PAYMENTS_HTTP_HEADERS,
  PAYMENTS_HTTP_MESSAGES,
  PAYMENTS_HTTP_ROUTES,
  PAYMENTS_RAW_AMOUNT_VALIDATION,
} from './payments-http.constants';

interface JsonReviverContext {
  source?: string;
}

/**
 * Valida en el cuerpo JSON crudo que el campo `amount` haya sido enviado como entero puro en centavos,
 * rechazando valores como `250.00` o `2.5e2` que `JSON.parse` convertiría silenciosamente a entero.
 *
 * @param rawBody - Buffer crudo de la petición HTTP preservado por NestJS (`rawBody: true`).
 */
function assertRawIntegerAmount(rawBody: Buffer | undefined): void {
  if (!rawBody || rawBody.length === 0) {
    return;
  }

  const rawText = rawBody.toString(PAYMENTS_RAW_AMOUNT_VALIDATION.ENCODING);
  let inspectedWithSource = false;

  const reviver = (key: string, value: unknown, context?: JsonReviverContext): unknown => {
    if (key === PAYMENTS_RAW_AMOUNT_VALIDATION.FIELD_NAME && typeof context?.source === 'string') {
      inspectedWithSource = true;
      if (!PAYMENTS_RAW_AMOUNT_VALIDATION.STRICT_INTEGER_PATTERN.test(context.source)) {
        throw new BadRequestException(PAYMENTS_HTTP_MESSAGES.INVALID_AMOUNT_FORMAT);
      }
    }
    return value;
  };

  JSON.parse(rawText, reviver as Parameters<typeof JSON.parse>[1]);

  if (!inspectedWithSource) {
    const match = PAYMENTS_RAW_AMOUNT_VALIDATION.RAW_FIELD_REGEX.exec(rawText);
    if (match?.[1] && !PAYMENTS_RAW_AMOUNT_VALIDATION.STRICT_INTEGER_PATTERN.test(match[1])) {
      throw new BadRequestException(PAYMENTS_HTTP_MESSAGES.INVALID_AMOUNT_FORMAT);
    }
  }
}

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
   * @param dto - Payload validado del cobro en centavos enteros.
   * @param rawIdempotencyKey - Encabezado HTTP obligatorio `Idempotency-Key`.
   * @param request - Petición HTTP con acceso a `rawBody` para validar enteros estrictos.
   * @param response - Objeto `Response` de Express en modo `passthrough`.
   * @returns Estado y datos de la orden de pago.
   */
  @Post()
  public async createPayment(
    @Body() dto: CreatePaymentDto,
    @Headers(PAYMENTS_HTTP_HEADERS.IDEMPOTENCY_KEY) rawIdempotencyKey: string | undefined,
    @Req() request: RawBodyRequest<Request>,
    @Res({ passthrough: true }) response: Response,
  ): Promise<PaymentOrderResponse> {
    assertRawIntegerAmount(request.rawBody);

    const idempotencyKey = (rawIdempotencyKey ?? '').trim();
    if (!idempotencyKey) {
      throw new BadRequestException(PAYMENTS_HTTP_MESSAGES.MISSING_IDEMPOTENCY_KEY);
    }

    if (idempotencyKey.length > PAYMENTS_DTO_RULES.MAX_IDEMPOTENCY_KEY_LENGTH) {
      throw new BadRequestException(PAYMENTS_HTTP_MESSAGES.INVALID_IDEMPOTENCY_KEY);
    }

    try {
      const result = await this.createPaymentUseCase.execute({
        merchantId: dto.merchantId,
        idempotencyKey,
        amountCents: BigInt(dto.amount),
        currency: dto.currency,
        reference: dto.reference,
        cardToken: dto.cardToken,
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
