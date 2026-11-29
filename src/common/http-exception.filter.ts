import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { HTTP_EXCEPTION_DEFAULTS, HTTP_EXCEPTION_LOG_MESSAGES } from './http-exception.constants';
import { sanitizeForLogs, sanitizeTextForLogs } from './pci-sanitizer';

export interface SanitizedHttpErrorResponse {
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  timestamp: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function extractClientMessage(responseBody: unknown, fallback: string): string | string[] {
  if (typeof responseBody === 'string') {
    return sanitizeTextForLogs(responseBody);
  }

  if (isRecord(responseBody)) {
    const rawMessage = responseBody.message;
    if (typeof rawMessage === 'string') {
      return sanitizeTextForLogs(rawMessage);
    }
    if (Array.isArray(rawMessage)) {
      return rawMessage.map((item) => sanitizeTextForLogs(String(item)));
    }
  }

  return sanitizeTextForLogs(fallback);
}

function extractErrorName(responseBody: unknown, fallback: string): string {
  if (isRecord(responseBody) && typeof responseBody.error === 'string') {
    return responseBody.error;
  }
  return fallback;
}

@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalHttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const path = sanitizeTextForLogs(request?.originalUrl ?? HTTP_EXCEPTION_DEFAULTS.UNKNOWN_PATH);
    const timestamp = new Date().toISOString();

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const rawResponse = exception.getResponse();
      const isServerError = statusCode >= HttpStatus.INTERNAL_SERVER_ERROR;
      const shouldMaskMessage = isServerError && statusCode !== HttpStatus.SERVICE_UNAVAILABLE;

      const body: SanitizedHttpErrorResponse = {
        statusCode,
        error: shouldMaskMessage
          ? HTTP_EXCEPTION_DEFAULTS.INTERNAL_ERROR_NAME
          : extractErrorName(rawResponse, exception.name),
        message: shouldMaskMessage
          ? HTTP_EXCEPTION_DEFAULTS.INTERNAL_ERROR_MESSAGE
          : extractClientMessage(rawResponse, exception.message),
        path,
        timestamp,
      };

      if (isServerError) {
        this.logger.error(
          JSON.stringify(
            sanitizeForLogs({
              event: HTTP_EXCEPTION_LOG_MESSAGES.UNHANDLED_SERVER_ERROR,
              statusCode,
              path,
              error: exception.name,
              detail: exception.message,
            }),
          ),
        );
      } else {
        this.logger.warn(
          JSON.stringify(
            sanitizeForLogs({
              event: HTTP_EXCEPTION_LOG_MESSAGES.CLIENT_HTTP_ERROR,
              statusCode,
              path,
              error: body.error,
            }),
          ),
        );
      }

      response.status(statusCode).json(body);
      return;
    }

    const errorName =
      exception instanceof Error ? exception.name : HTTP_EXCEPTION_DEFAULTS.UNKNOWN_ERROR_NAME;
    const errorMessage =
      exception instanceof Error
        ? exception.message
        : HTTP_EXCEPTION_DEFAULTS.INTERNAL_ERROR_MESSAGE;

    this.logger.error(
      JSON.stringify(
        sanitizeForLogs({
          event: HTTP_EXCEPTION_LOG_MESSAGES.UNHANDLED_SERVER_ERROR,
          statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
          path,
          error: errorName,
          detail: errorMessage,
        }),
      ),
    );

    const body: SanitizedHttpErrorResponse = {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: HTTP_EXCEPTION_DEFAULTS.INTERNAL_ERROR_NAME,
      message: HTTP_EXCEPTION_DEFAULTS.INTERNAL_ERROR_MESSAGE,
      path,
      timestamp,
    };

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json(body);
  }
}
