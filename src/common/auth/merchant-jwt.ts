import { createHmac, timingSafeEqual } from 'node:crypto';
import { AUTH_ERRORS, AUTH_JWT_RULES } from './auth.constants';

export interface MerchantJwtClaims {
  /** UUID del comercio autenticado. */
  sub: string;
  /** Expiración en segundos Unix. */
  exp: number;
  /** Emisión en segundos Unix. */
  iat?: number;
}

/** Error de validación de JWT; su mensaje nunca se devuelve tal cual al cliente. */
export class InvalidMerchantJwtError extends Error {
  /**
   * Crea un error de JWT inválido.
   *
   * @param message - Motivo interno del rechazo.
   */
  constructor(message: string) {
    super(message);
    this.name = InvalidMerchantJwtError.name;
  }
}

/**
 * Codifica un objeto JSON en base64url.
 *
 * @param value - Objeto a serializar.
 * @returns Segmento base64url.
 */
function encodeSegment(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString(AUTH_JWT_RULES.ENCODING);
}

/**
 * Decodifica un segmento base64url a objeto JSON.
 *
 * @param segment - Segmento base64url del JWT.
 * @returns Objeto decodificado.
 */
function decodeSegment(segment: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(segment, AUTH_JWT_RULES.ENCODING).toString('utf8'),
    );
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new InvalidMerchantJwtError(AUTH_ERRORS.MALFORMED_TOKEN);
    }
    return parsed as Record<string, unknown>;
  } catch {
    throw new InvalidMerchantJwtError(AUTH_ERRORS.MALFORMED_TOKEN);
  }
}

/**
 * Calcula la firma HMAC-SHA256 de `header.payload`.
 *
 * @param signingInput - Texto `header.payload` a firmar.
 * @param secret - Secreto compartido HS256.
 * @returns Firma en bytes.
 */
function sign(signingInput: string, secret: string): Buffer {
  return createHmac(AUTH_JWT_RULES.HMAC_DIGEST, secret).update(signingInput).digest();
}

/**
 * Firma un JWT HS256 para un comercio (usado por el script de token de desarrollo y por los tests).
 *
 * @param merchantId - UUID del comercio que irá en `sub`.
 * @param secret - Secreto compartido HS256.
 * @param ttlSeconds - Vigencia del token en segundos.
 * @param nowSeconds - Momento actual en segundos Unix (inyectable para pruebas).
 * @returns JWT compacto `header.payload.signature`.
 */
export function signMerchantJwt(
  merchantId: string,
  secret: string,
  ttlSeconds: number = AUTH_JWT_RULES.DEFAULT_TTL_SECONDS,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): string {
  const header = encodeSegment({ alg: AUTH_JWT_RULES.ALGORITHM, typ: AUTH_JWT_RULES.TYPE });
  const payload = encodeSegment({ sub: merchantId, iat: nowSeconds, exp: nowSeconds + ttlSeconds });
  const signingInput = `${header}${AUTH_JWT_RULES.SEGMENT_SEPARATOR}${payload}`;
  const signature = sign(signingInput, secret).toString(AUTH_JWT_RULES.ENCODING);
  return `${signingInput}${AUTH_JWT_RULES.SEGMENT_SEPARATOR}${signature}`;
}

/**
 * Verifica un JWT HS256: formato, algoritmo, firma (en tiempo constante), expiración y `sub`.
 *
 * @param token - JWT compacto recibido en `Authorization: Bearer`.
 * @param secret - Secreto compartido HS256.
 * @param nowSeconds - Momento actual en segundos Unix (inyectable para pruebas).
 * @returns Claims validados del comercio.
 */
export function verifyMerchantJwt(
  token: string,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): MerchantJwtClaims {
  const segments = token.split(AUTH_JWT_RULES.SEGMENT_SEPARATOR);
  if (segments.length !== AUTH_JWT_RULES.SEGMENT_COUNT || segments.some((s) => s.length === 0)) {
    throw new InvalidMerchantJwtError(AUTH_ERRORS.MALFORMED_TOKEN);
  }

  const [headerSegment, payloadSegment, signatureSegment] = segments;
  const header = decodeSegment(headerSegment);
  if (header.alg !== AUTH_JWT_RULES.ALGORITHM) {
    throw new InvalidMerchantJwtError(AUTH_ERRORS.UNSUPPORTED_ALGORITHM);
  }

  const expected = sign(
    `${headerSegment}${AUTH_JWT_RULES.SEGMENT_SEPARATOR}${payloadSegment}`,
    secret,
  );
  const received = Buffer.from(signatureSegment, AUTH_JWT_RULES.ENCODING);
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    throw new InvalidMerchantJwtError(AUTH_ERRORS.INVALID_SIGNATURE);
  }

  const payload = decodeSegment(payloadSegment);
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    throw new InvalidMerchantJwtError(AUTH_ERRORS.MISSING_EXPIRATION);
  }
  if (payload.exp + AUTH_JWT_RULES.CLOCK_SKEW_SECONDS <= nowSeconds) {
    throw new InvalidMerchantJwtError(AUTH_ERRORS.EXPIRED_TOKEN);
  }
  if (typeof payload.sub !== 'string' || !AUTH_JWT_RULES.MERCHANT_ID_PATTERN.test(payload.sub)) {
    throw new InvalidMerchantJwtError(AUTH_ERRORS.INVALID_SUBJECT);
  }

  return {
    sub: payload.sub,
    exp: payload.exp,
    iat: typeof payload.iat === 'number' ? payload.iat : undefined,
  };
}
