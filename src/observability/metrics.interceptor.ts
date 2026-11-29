import {
  type CallHandler,
  type ExecutionContext,
  HttpException,
  Inject,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { type Observable, tap } from 'rxjs';
import { MetricsService } from './metrics.service';
import { OBSERVABILITY_METRICS } from './observability.constants';

/**
 * Resuelve una etiqueta de ruta estable para Prometheus evitando cardinalidad alta por parámetros.
 *
 * @param request - Petición HTTP de Express.
 * @returns Plantilla de ruta normalizada o etiqueta desconocida.
 */
function resolveRouteLabel(request: Request): string {
  const routePath =
    typeof request.route === 'object' &&
    request.route !== null &&
    'path' in request.route &&
    typeof request.route.path === 'string'
      ? request.route.path
      : undefined;

  if (routePath) {
    return `${request.baseUrl ?? ''}${routePath}`;
  }

  return request.path || OBSERVABILITY_METRICS.UNKNOWN_ROUTE;
}

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(@Inject(MetricsService) private readonly metricsService: MetricsService) {}

  /**
   * Mide la latencia de cada petición HTTP y registra respuestas exitosas y errores en `MetricsService`.
   *
   * @param context - Contexto de ejecución de NestJS.
   * @param next - Siguiente manejador en el pipeline de interceptores.
   * @returns Observable de la respuesta original instrumentado con métricas.
   */
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const httpContext = context.switchToHttp();
    const request = httpContext.getRequest<Request>();
    const response = httpContext.getResponse<Response>();
    const startNs = process.hrtime.bigint();

    return next.handle().pipe(
      tap({
        next: () => {
          const elapsedSeconds =
            Number(process.hrtime.bigint() - startNs) /
            OBSERVABILITY_METRICS.NANOSECONDS_PER_SECOND;
          this.metricsService.recordHttpRequest(
            request.method,
            resolveRouteLabel(request),
            response.statusCode,
            elapsedSeconds,
          );
        },
        error: (error: unknown) => {
          const elapsedSeconds =
            Number(process.hrtime.bigint() - startNs) /
            OBSERVABILITY_METRICS.NANOSECONDS_PER_SECOND;
          const statusCode =
            error instanceof HttpException
              ? error.getStatus()
              : OBSERVABILITY_METRICS.ERROR_STATUS_FALLBACK;
          this.metricsService.recordHttpRequest(
            request.method,
            resolveRouteLabel(request),
            statusCode,
            elapsedSeconds,
          );
        },
      }),
    );
  }
}
