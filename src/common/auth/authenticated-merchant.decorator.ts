import { type ExecutionContext, UnauthorizedException, createParamDecorator } from '@nestjs/common';
import { AUTH_HTTP_MESSAGES } from './auth.constants';
import type { AuthenticatedRequest } from './merchant-jwt.guard';

/**
 * Extrae el `merchantId` que `MerchantJwtGuard` adjuntó a la petición desde el `sub` del JWT.
 *
 * @param _data - Metadato opcional del decorador (no utilizado).
 * @param ctx - Contexto de ejecución de NestJS.
 * @returns UUID del comercio autenticado.
 */
function extractAuthenticatedMerchantId(_data: unknown, ctx: ExecutionContext): string {
  const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
  if (!request.merchantId) {
    throw new UnauthorizedException(AUTH_HTTP_MESSAGES.UNAUTHORIZED);
  }
  return request.merchantId;
}

export const AuthenticatedMerchantId = createParamDecorator(extractAuthenticatedMerchantId);
