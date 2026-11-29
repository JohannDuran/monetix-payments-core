import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { OBSERVABILITY_HEALTH, OBSERVABILITY_ROUTES } from './observability.constants';

export interface HealthCheckResponse {
  status: string;
  service: string;
  timestamp: string;
  checks: {
    database: string;
  };
}

@SkipThrottle()
@Controller(OBSERVABILITY_ROUTES.HEALTH)
export class HealthController {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /**
   * Verifica la disponibilidad de PostgreSQL ejecutando un ping liviano (`SELECT 1`).
   *
   * @returns Estado de salud del servicio y de la base de datos.
   */
  @Get()
  async check(): Promise<HealthCheckResponse> {
    const timestamp = new Date().toISOString();

    try {
      await this.dataSource.query(OBSERVABILITY_HEALTH.DB_PING_QUERY);
      return {
        status: OBSERVABILITY_HEALTH.STATUS_OK,
        service: OBSERVABILITY_HEALTH.SERVICE_NAME,
        timestamp,
        checks: {
          database: OBSERVABILITY_HEALTH.COMPONENT_UP,
        },
      };
    } catch {
      throw new ServiceUnavailableException({
        status: OBSERVABILITY_HEALTH.STATUS_DEGRADED,
        service: OBSERVABILITY_HEALTH.SERVICE_NAME,
        timestamp,
        message: OBSERVABILITY_HEALTH.DB_UNAVAILABLE_MESSAGE,
        checks: {
          database: OBSERVABILITY_HEALTH.COMPONENT_DOWN,
        },
      });
    }
  }
}
