import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import {
  AUTH_ENV_KEYS,
  AUTH_ERRORS,
  AUTH_HTTP,
  AUTH_HTTP_MESSAGES,
  AUTH_JWT_RULES,
} from './auth.constants';
import { verifyMerchantJwt } from './merchant-jwt';

export interface AuthenticatedRequest extends Request {
  merchantId?: string;
}

/**
 * Guard global: exige `Authorization: Bearer <jwt>` firmado con HS256 y adjunta el `merchantId`
 * (claim `sub`) a la petición. Las rutas marcadas con `@Public()` quedan excluidas.
 */
@Injectable()
export class MerchantJwtGuard implements CanActivate {
  private readonly secret: string;

  /**
   * Lee el secreto JWT al arrancar y falla de inmediato si falta o es débil (fail-fast).
   *
   * @param reflector - Lector de metadatos para detectar `@Public()`.
   * @param configService - Configuración de entorno de NestJS.
   */
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(ConfigService) configService: ConfigService,
  ) {
    const secret = (
      configService.get<string>(AUTH_ENV_KEYS.JWT_SECRET) ??
      process.env[AUTH_ENV_KEYS.JWT_SECRET] ??
      ''
    ).trim();

    if (!secret) {
      throw new Error(AUTH_ERRORS.MISSING_SECRET);
    }
    if (secret.length < AUTH_JWT_RULES.MIN_SECRET_LENGTH) {
      throw new Error(AUTH_ERRORS.WEAK_SECRET);
    }
    this.secret = secret;
  }

  /**
   * Valida el bearer token de la petición actual.
   *
   * @param context - Contexto de ejecución de NestJS.
   * @returns `true` si la ruta es pública o el token es válido; lanza `401` en otro caso.
   */
  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(AUTH_HTTP.IS_PUBLIC_METADATA_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers[AUTH_HTTP.AUTHORIZATION_HEADER];
    if (typeof header !== 'string' || !header.startsWith(AUTH_HTTP.BEARER_PREFIX)) {
      throw new UnauthorizedException(AUTH_HTTP_MESSAGES.UNAUTHORIZED);
    }

    try {
      const token = header.slice(AUTH_HTTP.BEARER_PREFIX.length).trim();
      const claims = verifyMerchantJwt(token, this.secret);
      request.merchantId = claims.sub;
      return true;
    } catch {
      throw new UnauthorizedException(AUTH_HTTP_MESSAGES.UNAUTHORIZED);
    }
  }
}
