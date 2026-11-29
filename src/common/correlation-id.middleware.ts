import * as crypto from 'node:crypto';
import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { CORRELATION_ID_CONFIG } from './correlation-id.constants';

export interface CorrelatedRequest extends Request {
  correlationId?: string;
}

/**
 * Resuelve un identificador de correlación seguro desde la cabecera entrante o genera un UUIDv4.
 *
 * @param rawHeader - Valor crudo recibido en la cabecera `x-correlation-id`.
 * @returns Identificador de correlación validado y seguro para logs y cabeceras HTTP.
 */
function resolveCorrelationId(rawHeader: string | string[] | undefined): string {
  const candidate = (Array.isArray(rawHeader) ? rawHeader[0] : rawHeader)?.trim();
  if (candidate && CORRELATION_ID_CONFIG.ALLOWED_PATTERN.test(candidate)) {
    return candidate;
  }

  return crypto.randomUUID();
}

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  /**
   * Asigna y propaga el encabezado `X-Correlation-Id` en cada petición HTTP antes de Guards y Pipes.
   *
   * @param req - Petición HTTP entrante extendida con `correlationId`.
   * @param res - Respuesta HTTP saliente donde se adjunta la cabecera `X-Correlation-Id`.
   * @param next - Función para continuar al siguiente bloque del pipeline NestJS.
   */
  public use(req: CorrelatedRequest, res: Response, next: NextFunction): void {
    const correlationId = resolveCorrelationId(req.headers[CORRELATION_ID_CONFIG.REQUEST_HEADER]);
    req.correlationId = correlationId;
    req.headers[CORRELATION_ID_CONFIG.REQUEST_HEADER] = correlationId;
    res.setHeader(CORRELATION_ID_CONFIG.RESPONSE_HEADER, correlationId);
    next();
  }
}
