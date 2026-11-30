import {
  BadRequestException,
  Inject,
  Injectable,
  type PipeTransform,
  type RawBodyRequest,
  Scope,
} from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import type { Request } from 'express';
import { CreatePaymentDto } from './create-payment.dto';
import { PAYMENTS_HTTP_MESSAGES, PAYMENTS_RAW_AMOUNT_VALIDATION } from './payments-http.constants';

interface JsonReviverContext {
  source?: string;
}

@Injectable({ scope: Scope.REQUEST })
export class StrictIntegerAmountPipe implements PipeTransform<CreatePaymentDto, CreatePaymentDto> {
  constructor(@Inject(REQUEST) private readonly request: RawBodyRequest<Request>) {}

  /**
   * Valida en el JSON crudo que `amount` fue enviado como entero puro en centavos,
   * rechazando valores como `250.00` o `2.5e2` antes de llegar al controlador.
   *
   * @param value - DTO ya validado por el `ValidationPipe` global.
   * @returns El mismo DTO sin mutar cuando `amount` es un entero estricto.
   */
  public transform(value: CreatePaymentDto): CreatePaymentDto {
    const rawBody = this.request?.rawBody;
    if (!rawBody || rawBody.length === 0) {
      return value;
    }

    const rawText = rawBody.toString(PAYMENTS_RAW_AMOUNT_VALIDATION.ENCODING);
    let inspectedWithSource = false;

    const reviver = (key: string, parsedValue: unknown, context?: JsonReviverContext): unknown => {
      if (
        key === PAYMENTS_RAW_AMOUNT_VALIDATION.FIELD_NAME &&
        typeof context?.source === 'string'
      ) {
        inspectedWithSource = true;
        if (!PAYMENTS_RAW_AMOUNT_VALIDATION.STRICT_INTEGER_PATTERN.test(context.source)) {
          throw new BadRequestException(PAYMENTS_HTTP_MESSAGES.INVALID_AMOUNT_FORMAT);
        }
      }
      return parsedValue;
    };

    JSON.parse(rawText, reviver as Parameters<typeof JSON.parse>[1]);

    if (!inspectedWithSource) {
      const match = PAYMENTS_RAW_AMOUNT_VALIDATION.RAW_FIELD_REGEX.exec(rawText);
      if (match?.[1] && !PAYMENTS_RAW_AMOUNT_VALIDATION.STRICT_INTEGER_PATTERN.test(match[1])) {
        throw new BadRequestException(PAYMENTS_HTTP_MESSAGES.INVALID_AMOUNT_FORMAT);
      }
    }

    return value;
  }
}
