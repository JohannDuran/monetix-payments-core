import { Injectable } from '@nestjs/common';
import { Counter, Histogram, Registry, collectDefaultMetrics } from 'prom-client';
import { OBSERVABILITY_METRICS } from './observability.constants';

@Injectable()
export class MetricsService {
  private readonly registry: Registry;
  private readonly httpRequestsTotal: Counter<string>;
  private readonly httpRequestDurationSeconds: Histogram<string>;

  constructor() {
    this.registry = new Registry();

    collectDefaultMetrics({
      register: this.registry,
      prefix: OBSERVABILITY_METRICS.PREFIX,
    });

    this.httpRequestsTotal = new Counter({
      name: OBSERVABILITY_METRICS.HTTP_REQUESTS_TOTAL_NAME,
      help: OBSERVABILITY_METRICS.HTTP_REQUESTS_TOTAL_HELP,
      labelNames: [...OBSERVABILITY_METRICS.LABELS],
      registers: [this.registry],
    });

    this.httpRequestDurationSeconds = new Histogram({
      name: OBSERVABILITY_METRICS.HTTP_REQUEST_DURATION_NAME,
      help: OBSERVABILITY_METRICS.HTTP_REQUEST_DURATION_HELP,
      labelNames: [...OBSERVABILITY_METRICS.LABELS],
      buckets: [...OBSERVABILITY_METRICS.DURATION_BUCKETS],
      registers: [this.registry],
    });
  }

  recordHttpRequest(
    method: string,
    route: string,
    statusCode: number,
    durationSeconds: number,
  ): void {
    const labels = {
      method,
      route,
      status_code: String(statusCode),
    };

    this.httpRequestsTotal.inc(labels);
    this.httpRequestDurationSeconds.observe(labels, durationSeconds);
  }

  async getMetrics(): Promise<string> {
    return this.registry.metrics();
  }

  getContentType(): string {
    return this.registry.contentType;
  }
}
