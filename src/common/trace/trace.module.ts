import { type MiddlewareConsumer, Module, type NestModule, RequestMethod } from '@nestjs/common';
import { TRACE_CONFIG } from './trace.constants';
import { TraceMiddleware } from './trace.middleware';

/**
 * Módulo NestJS que registra el middleware global de `trace-id`.
 */
@Module({})
export class TraceModule implements NestModule {
  /**
   * Aplica `TraceMiddleware` a todas las rutas HTTP de la aplicación.
   *
   * @param consumer - Consumidor de middlewares de NestJS.
   * @returns Nada (`void`).
   */
  public configure(consumer: MiddlewareConsumer): void {
    consumer.apply(TraceMiddleware).forRoutes({
      path: TRACE_CONFIG.ROUTES_PATTERN,
      method: RequestMethod.ALL,
    });
  }
}
