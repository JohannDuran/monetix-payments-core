import * as crypto from 'node:crypto';
import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { TRACE_CONFIG } from './trace.constants';

/**
 * Extiende la petición HTTP con el identificador de traza correlacionado (`traceId`).
 */
export interface TracedRequest extends Request {
  traceId?: string;
}

/**
 * Resuelve un `trace-id` seguro desde la cabecera entrante o genera un UUIDv4.
 *
 * @param rawHeader - Valor crudo recibido en la cabecera `x-trace-id`.
 * @returns Identificador de traza validado y seguro para logs y cabeceras HTTP.
 */
function resolveTraceId(rawHeader: string | string[] | undefined): string {
  const candidate = (Array.isArray(rawHeader) ? rawHeader[0] : rawHeader)?.trim();
  if (candidate && TRACE_CONFIG.ALLOWED_PATTERN.test(candidate)) {
    return candidate;
  }

  return crypto.randomUUID();
}

/**
 * Middleware que asigna y propaga `X-Trace-Id` en cada petición HTTP antes de Guards y Pipes.
 */
@Injectable()
export class TraceMiddleware implements NestMiddleware {
  /**
   * Extrae o genera `traceId`, lo adjunta a la petición y lo envía en la cabecera de respuesta.
   *
   * @param req - Petición HTTP entrante extendida con `traceId`.
   * @param res - Respuesta HTTP saliente donde se adjunta la cabecera `X-Trace-Id`.
   * @param next - Función para continuar al siguiente bloque del pipeline NestJS.
   * @returns Nada (`void`).
   */
  public use(req: TracedRequest, res: Response, next: NextFunction): void {
    const traceId = resolveTraceId(req.headers[TRACE_CONFIG.REQUEST_HEADER]);
    req.traceId = traceId;
    req.headers[TRACE_CONFIG.REQUEST_HEADER] = traceId;
    res.setHeader(TRACE_CONFIG.RESPONSE_HEADER, traceId);
    next();
  }
}
