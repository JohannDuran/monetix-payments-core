import { type ExecutionContext, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Reflector } from '@nestjs/core';
import { AUTH_JWT_RULES } from '../src/common/auth/auth.constants';
import {
  InvalidMerchantJwtError,
  signMerchantJwt,
  verifyMerchantJwt,
} from '../src/common/auth/merchant-jwt';
import { type AuthenticatedRequest, MerchantJwtGuard } from '../src/common/auth/merchant-jwt.guard';
import {
  AUTH_TEST_IDS,
  AUTH_TEST_SECRETS,
  AUTH_TEST_TIMES,
  AUTH_TEST_TOKENS,
} from './auth.unit.constants';

/**
 * Codifica un objeto JSON en base64url para construir tokens manipulados en las pruebas.
 *
 * @param value - Objeto a codificar.
 * @returns Segmento base64url.
 */
function segment(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString(AUTH_JWT_RULES.ENCODING);
}

/**
 * Crea un `ConfigService` mínimo que devuelve el secreto indicado.
 *
 * @param secret - Valor de `JWT_SECRET` a simular.
 * @returns Doble de prueba de `ConfigService`.
 */
function configWith(secret: string | undefined): ConfigService {
  return { get: () => secret } as unknown as ConfigService;
}

/**
 * Crea un `Reflector` mínimo que indica si la ruta es pública.
 *
 * @param isPublic - Resultado simulado de `@Public()`.
 * @returns Doble de prueba de `Reflector`.
 */
function reflectorWith(isPublic: boolean): Reflector {
  return { getAllAndOverride: () => isPublic } as unknown as Reflector;
}

/**
 * Construye un `ExecutionContext` HTTP con la cabecera `Authorization` indicada.
 *
 * @param request - Petición simulada que recibirá el `merchantId`.
 * @returns Contexto de ejecución de prueba.
 */
function contextFor(request: AuthenticatedRequest): ExecutionContext {
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('merchant JWT (HS256)', () => {
  const now = AUTH_TEST_TIMES.NOW_SECONDS;

  it('firma y verifica un token devolviendo el merchantId en sub', () => {
    const token = signMerchantJwt(
      AUTH_TEST_IDS.MERCHANT_ID,
      AUTH_TEST_SECRETS.VALID,
      AUTH_TEST_TIMES.TTL_SECONDS,
      now,
    );
    const claims = verifyMerchantJwt(token, AUTH_TEST_SECRETS.VALID, now);
    expect(claims.sub).toBe(AUTH_TEST_IDS.MERCHANT_ID);
    expect(claims.exp).toBe(now + AUTH_TEST_TIMES.TTL_SECONDS);
  });

  it('rechaza un token firmado con otro secreto', () => {
    const token = signMerchantJwt(AUTH_TEST_IDS.MERCHANT_ID, AUTH_TEST_SECRETS.OTHER, 60, now);
    expect(() => verifyMerchantJwt(token, AUTH_TEST_SECRETS.VALID, now)).toThrow(
      InvalidMerchantJwtError,
    );
  });

  it('rechaza un token expirado', () => {
    const token = signMerchantJwt(
      AUTH_TEST_IDS.MERCHANT_ID,
      AUTH_TEST_SECRETS.VALID,
      AUTH_TEST_TIMES.TTL_SECONDS,
      now,
    );
    expect(() =>
      verifyMerchantJwt(token, AUTH_TEST_SECRETS.VALID, AUTH_TEST_TIMES.AFTER_EXPIRY_SECONDS),
    ).toThrow(InvalidMerchantJwtError);
  });

  it('rechaza alg none y payload alterado', () => {
    const valid = signMerchantJwt(AUTH_TEST_IDS.MERCHANT_ID, AUTH_TEST_SECRETS.VALID, 60, now);
    const [, payload, signature] = valid.split('.');

    const noneToken = `${segment({ alg: 'none', typ: 'JWT' })}.${payload}.${signature}`;
    expect(() => verifyMerchantJwt(noneToken, AUTH_TEST_SECRETS.VALID, now)).toThrow(
      InvalidMerchantJwtError,
    );

    const [header] = valid.split('.');
    const tampered = `${header}.${segment({ sub: AUTH_TEST_IDS.MERCHANT_ID, exp: now + 999_999 })}.${signature}`;
    expect(() => verifyMerchantJwt(tampered, AUTH_TEST_SECRETS.VALID, now)).toThrow(
      InvalidMerchantJwtError,
    );
  });

  it('rechaza tokens mal formados o con sub que no es UUID', () => {
    expect(() =>
      verifyMerchantJwt(AUTH_TEST_TOKENS.MALFORMED, AUTH_TEST_SECRETS.VALID, now),
    ).toThrow(InvalidMerchantJwtError);
    const token = signMerchantJwt(AUTH_TEST_IDS.NOT_A_UUID, AUTH_TEST_SECRETS.VALID, 60, now);
    expect(() => verifyMerchantJwt(token, AUTH_TEST_SECRETS.VALID, now)).toThrow(
      InvalidMerchantJwtError,
    );
  });
});

describe('MerchantJwtGuard', () => {
  it('falla al arrancar si JWT_SECRET falta o es débil (fail-fast)', () => {
    expect(() => new MerchantJwtGuard(reflectorWith(false), configWith(undefined))).toThrow();
    expect(
      () => new MerchantJwtGuard(reflectorWith(false), configWith(AUTH_TEST_SECRETS.WEAK)),
    ).toThrow();
  });

  it('deja pasar rutas marcadas con @Public() sin token', () => {
    const guard = new MerchantJwtGuard(reflectorWith(true), configWith(AUTH_TEST_SECRETS.VALID));
    const request = { headers: {} } as AuthenticatedRequest;
    expect(guard.canActivate(contextFor(request))).toBe(true);
  });

  it('responde 401 sin Authorization o con token inválido', () => {
    const guard = new MerchantJwtGuard(reflectorWith(false), configWith(AUTH_TEST_SECRETS.VALID));
    expect(() => guard.canActivate(contextFor({ headers: {} } as AuthenticatedRequest))).toThrow(
      UnauthorizedException,
    );
    const badRequest = {
      headers: { authorization: `${AUTH_TEST_TOKENS.BEARER_PREFIX}${AUTH_TEST_TOKENS.MALFORMED}` },
    } as unknown as AuthenticatedRequest;
    expect(() => guard.canActivate(contextFor(badRequest))).toThrow(UnauthorizedException);
  });

  it('adjunta el merchantId del token a la petición', () => {
    const guard = new MerchantJwtGuard(reflectorWith(false), configWith(AUTH_TEST_SECRETS.VALID));
    const token = signMerchantJwt(AUTH_TEST_IDS.MERCHANT_ID, AUTH_TEST_SECRETS.VALID);
    const request = {
      headers: { authorization: `${AUTH_TEST_TOKENS.BEARER_PREFIX}${token}` },
    } as unknown as AuthenticatedRequest;
    expect(guard.canActivate(contextFor(request))).toBe(true);
    expect(request.merchantId).toBe(AUTH_TEST_IDS.MERCHANT_ID);
  });
});
