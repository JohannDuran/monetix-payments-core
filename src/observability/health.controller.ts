import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { Public } from '../common/auth/public.decorator';
import { OPENAPI_TAGS } from '../docs/openapi.constants';
import { OBSERVABILITY_HEALTH, OBSERVABILITY_ROUTES } from './observability.constants';

export interface HealthCheckResponse {
  status: string;
  service: string;
  timestamp: string;
  checks: {
    database: string;
  };
}

@ApiTags(OPENAPI_TAGS.OBSERVABILITY.NAME)
@Public()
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
  @ApiOperation({
    summary: 'Healthcheck del servicio y PostgreSQL',
    description:
      'Ejecuta un ping liviano (`SELECT 1`) contra PostgreSQL y devuelve el estado de salud.',
  })
  @ApiResponse({ status: 200, description: 'Servicio y base de datos operativos.' })
  @ApiResponse({ status: 503, description: 'Base de datos temporalmente no disponible.' })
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
