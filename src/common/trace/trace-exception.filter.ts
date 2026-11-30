import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { sanitizeTextForLogs } from '../pci-sanitizer';
import {
  TRACE_ERROR_MESSAGES,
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
   * Captura una excepción, adjunta el `traceId` y responde con un payload sanitizado PCI-DSS.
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
    const shouldMaskServerError =
      statusCode >= HttpStatus.INTERNAL_SERVER_ERROR &&
      statusCode !== HttpStatus.SERVICE_UNAVAILABLE;

    const rawResponse = isHttpException ? exception.getResponse() : null;
    const message = shouldMaskServerError
      ? TRACE_ERROR_MESSAGES.INTERNAL_SERVER_ERROR
      : this.resolveSafeMessage(isHttpException, rawResponse);
    const path = sanitizeTextForLogs(request.originalUrl ?? request.url);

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
   * Obtiene un mensaje de error sanitizado sin exponer detalles internos ni datos sensibles PCI-DSS.
   *
   * @param isHttpException - Indica si la excepción es una `HttpException` controlada.
   * @param rawResponse - Respuesta interna de la `HttpException`, si existe.
   * @returns Mensaje seguro para el cliente.
   */
  private resolveSafeMessage(isHttpException: boolean, rawResponse: unknown): string | string[] {
    if (!isHttpException) {
      return TRACE_ERROR_MESSAGES.INTERNAL_SERVER_ERROR;
    }

    if (typeof rawResponse === 'string') {
      return sanitizeTextForLogs(rawResponse);
    }

    if (typeof rawResponse === 'object' && rawResponse !== null && 'message' in rawResponse) {
      const candidate = (rawResponse as { message?: unknown }).message;
      if (typeof candidate === 'string') {
        return sanitizeTextForLogs(candidate);
      }
      if (Array.isArray(candidate)) {
        return candidate.map((item) => sanitizeTextForLogs(String(item)));
      }
    }

    return TRACE_ERROR_MESSAGES.REQUEST_ERROR;
  }
}
