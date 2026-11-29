import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  TRACE_ERROR_RESPONSE_KEYS,
  TRACE_INTERCEPTOR_LOG_EVENTS,
} from './trace-interceptor.constants';
import { TRACE_CONFIG } from './trace.constants';
import type { TracedRequest } from './trace.middleware';

/**
 * Filtro global que incluye `traceId` en la respuesta y en el log sanitizado sin filtrar datos sensibles.
 */
@Catch()
export class TraceExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(TraceExceptionFilter.name);

  /**
   * Captura una excepción, adjunta el `traceId` y responde con un payload seguro.
   *
   * @param exception - Excepción lanzada durante el ciclo de vida de la petición.
   * @param host - Host de argumentos de NestJS.
   * @returns Nada (`void`).
   */
  public catch(exception: unknown, host: ArgumentsHost): void {
    const httpContext = host.switchToHttp();
    const request = httpContext.getRequest<TracedRequest>();
    const response = httpContext.getResponse<Response>();
    const traceId = request[TRACE_CONFIG.REQUEST_PROPERTY] ?? '';

    const isHttpException = exception instanceof HttpException;
    const statusCode = isHttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    const rawResponse = isHttpException ? exception.getResponse() : null;
    const message = this.resolveSafeMessage(isHttpException, rawResponse);
    const path = request.originalUrl ?? request.url;

    if (traceId.length > 0 && !response.headersSent) {
      response.setHeader(TRACE_CONFIG.RESPONSE_HEADER, traceId);
    }

    this.logger.error({
      event: TRACE_INTERCEPTOR_LOG_EVENTS.REQUEST_FAILED,
      [TRACE_CONFIG.LOG_FIELD]: traceId,
      method: request.method,
      path,
      statusCode,
      errorName: exception instanceof Error ? exception.name : typeof exception,
    });

    response.status(statusCode).json({
      [TRACE_ERROR_RESPONSE_KEYS.TRACE_ID]: traceId,
      [TRACE_ERROR_RESPONSE_KEYS.STATUS_CODE]: statusCode,
      [TRACE_ERROR_RESPONSE_KEYS.MESSAGE]: message,
      [TRACE_ERROR_RESPONSE_KEYS.TIMESTAMP]: new Date().toISOString(),
      [TRACE_ERROR_RESPONSE_KEYS.PATH]: path,
    });
  }

  /**
   * Obtiene un mensaje de error seguro sin exponer detalles internos ni datos sensibles.
   *
   * @param isHttpException - Indica si la excepción es una `HttpException` controlada.
   * @param rawResponse - Respuesta interna de la `HttpException`, si existe.
   * @returns Mensaje seguro para el cliente.
   */
  private resolveSafeMessage(isHttpException: boolean, rawResponse: unknown): string | string[] {
    if (!isHttpException) {
      return 'Internal server error';
    }

    if (typeof rawResponse === 'string') {
      return rawResponse;
    }

    if (typeof rawResponse === 'object' && rawResponse !== null && 'message' in rawResponse) {
      const candidate = (rawResponse as { message?: unknown }).message;
      if (typeof candidate === 'string' || Array.isArray(candidate)) {
        return candidate as string | string[];
      }
    }

    return 'Request error';
  }
}
