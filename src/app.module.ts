import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_CONFIG_OPTIONS, APP_THROTTLER_DEFAULTS } from './app.constants';
import { GlobalHttpExceptionFilter } from './common/http-exception.filter';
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
      useClass: GlobalHttpExceptionFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: MetricsInterceptor,
    },
  ],
})
export class AppModule {}
