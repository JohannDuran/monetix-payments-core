import { type ExecutionContext, createParamDecorator } from '@nestjs/common';
import type { TracedRequest } from './trace.middleware';

/**
 * Extrae el `traceId` asignado a la petición HTTP actual mediante un decorador de parámetro.
 *
 * @param _data - Metadato opcional del decorador (no utilizado).
 * @param ctx - Contexto de ejecución de NestJS.
 * @returns Identificador de traza (`string`) de la petición actual.
 */
export const TraceId = createParamDecorator((_data: unknown, ctx: ExecutionContext): string => {
  const request = ctx.switchToHttp().getRequest<TracedRequest>();
  return request.traceId ?? '';
});
