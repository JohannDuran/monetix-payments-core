import { type ExecutionContext, createParamDecorator } from '@nestjs/common';
import { CORRELATION_ID_CONFIG } from './correlation-id.constants';
import type { CorrelatedRequest } from './correlation-id.middleware';

/**
 * Extrae el identificador de correlación asignado por `CorrelationIdMiddleware` en la petición HTTP.
 *
 * @param _data - Metadato opcional del decorador (no utilizado).
 * @param ctx - Contexto de ejecución de NestJS para la petición actual.
 * @returns Identificador de correlación o `undefined` si la petición no pasó por el middleware.
 */
function extractCorrelationId(_data: unknown, ctx: ExecutionContext): string | undefined {
  const request = ctx.switchToHttp().getRequest<CorrelatedRequest>();
  if (request.correlationId) {
    return request.correlationId;
  }

  const rawHeader = request.headers[CORRELATION_ID_CONFIG.REQUEST_HEADER];
  return Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
}

export const CorrelationId = createParamDecorator(extractCorrelationId);
