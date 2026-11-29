import { BadRequestException, type ExecutionContext, createParamDecorator } from '@nestjs/common';
import type { Request } from 'express';
import {
  PAYMENTS_DTO_RULES,
  PAYMENTS_HTTP_HEADERS,
  PAYMENTS_HTTP_MESSAGES,
} from './payments-http.constants';

/**
 * Extrae y valida la cabecera obligatoria `Idempotency-Key` desde el contexto HTTP de NestJS.
 *
 * @param _data - Metadato opcional del decorador (no utilizado).
 * @param ctx - Contexto de ejecución de NestJS para la petición actual.
 * @returns Llave de idempotencia recortada y validada.
 */
function extractIdempotencyKey(_data: unknown, ctx: ExecutionContext): string {
  const request = ctx.switchToHttp().getRequest<Request>();
  const rawHeader = request.headers[PAYMENTS_HTTP_HEADERS.IDEMPOTENCY_KEY];
  const rawValue = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  const idempotencyKey = (rawValue ?? '').trim();

  if (!idempotencyKey) {
    throw new BadRequestException(PAYMENTS_HTTP_MESSAGES.MISSING_IDEMPOTENCY_KEY);
  }

  if (idempotencyKey.length > PAYMENTS_DTO_RULES.MAX_IDEMPOTENCY_KEY_LENGTH) {
    throw new BadRequestException(PAYMENTS_HTTP_MESSAGES.INVALID_IDEMPOTENCY_KEY);
  }

  return idempotencyKey;
}

export const IdempotencyKey = createParamDecorator(extractIdempotencyKey);
