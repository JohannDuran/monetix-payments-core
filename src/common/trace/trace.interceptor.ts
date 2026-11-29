import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  Logger,
  type NestInterceptor,
} from '@nestjs/common';
import type { Response } from 'express';
import { type Observable, tap } from 'rxjs';
import { TRACE_INTERCEPTOR_LOG_EVENTS } from './trace-interceptor.constants';
import { TRACE_CONFIG } from './trace.constants';
import type { TracedRequest } from './trace.middleware';

/**
 * Interceptor que asocia el `traceId` a los logs estructurados y métricas de cada petición HTTP.
 */
@Injectable()
export class TraceInterceptor implements NestInterceptor {
  private readonly logger = new Logger(TraceInterceptor.name);

  /**
   * Registra el contexto de traza y latencia al completar la ejecución del handler.
   *
   * @param context - Contexto de ejecución de NestJS.
   * @param next - Siguiente manejador en la cadena de ejecución.
   * @returns Observable con la respuesta del handler.
   */
  public intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const startedAt = Date.now();
    const httpContext = context.switchToHttp();
    const request = httpContext.getRequest<TracedRequest>();
    const response = httpContext.getResponse<Response>();
    const traceId = request[TRACE_CONFIG.REQUEST_PROPERTY] ?? '';

    if (traceId.length > 0 && !response.headersSent) {
      response.setHeader(TRACE_CONFIG.RESPONSE_HEADER, traceId);
    }

    return next.handle().pipe(
      tap({
        next: () => {
          const durationMs = Date.now() - startedAt;
          this.logger.log({
            event: TRACE_INTERCEPTOR_LOG_EVENTS.REQUEST_COMPLETED,
            [TRACE_CONFIG.LOG_FIELD]: traceId,
            method: request.method,
            path: request.originalUrl ?? request.url,
            statusCode: response.statusCode,
            durationMs,
          });
        },
      }),
    );
  }
}
