import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_CONFIG_OPTIONS, APP_THROTTLER_DEFAULTS } from './app.constants';
import { CORRELATION_ID_CONFIG } from './common/correlation-id.constants';
import { CorrelationIdMiddleware } from './common/correlation-id.middleware';
import { TraceExceptionFilter } from './common/trace/trace-exception.filter';
import { TraceInterceptor } from './common/trace/trace.interceptor';
import { TraceModule } from './common/trace/trace.module';
import { DatabaseModule } from './infrastructure/database/database.module';
import { MetricsInterceptor } from './observability/metrics.interceptor';
import { ObservabilityModule } from './observability/observability.module';
import { PaymentsModule } from './payments/payments.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: APP_CONFIG_OPTIONS.IS_GLOBAL,
    }),
    ThrottlerModule.forRoot({
      throttlers: [
        {
          name: APP_THROTTLER_DEFAULTS.NAME,
          ttl: APP_THROTTLER_DEFAULTS.TTL_MS,
          limit: APP_THROTTLER_DEFAULTS.LIMIT,
        },
      ],
    }),
    DatabaseModule,
    TraceModule,
    ObservabilityModule,
    PaymentsModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_FILTER,
      useClass: TraceExceptionFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TraceInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: MetricsInterceptor,
    },
  ],
})
export class AppModule implements NestModule {
  /**
   * Registra los middlewares HTTP globales antes de Guards, Interceptors y Pipes.
   *
   * @param consumer - Consumidor de middlewares provisto por NestJS.
   */
  public configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationIdMiddleware).forRoutes(CORRELATION_ID_CONFIG.ROUTES_PATTERN);
  }
}
