import { Controller, Get, Inject, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { MetricsService } from './metrics.service';
import { OBSERVABILITY_METRICS, OBSERVABILITY_ROUTES } from './observability.constants';

@SkipThrottle()
@Controller(OBSERVABILITY_ROUTES.METRICS)
export class MetricsController {
  constructor(@Inject(MetricsService) private readonly metricsService: MetricsService) {}

  /**
   * Expone las métricas registradas en formato de texto plano compatible con Prometheus.
   *
   * @param response - Objeto `Response` de Express para escribir el `Content-Type` y el payload.
   */
  @Get()
  async getMetrics(@Res() response: Response): Promise<void> {
    const metricsPayload = await this.metricsService.getMetrics();
    response
      .setHeader(OBSERVABILITY_METRICS.CONTENT_TYPE_HEADER, this.metricsService.getContentType())
      .send(metricsPayload);
  }
}
