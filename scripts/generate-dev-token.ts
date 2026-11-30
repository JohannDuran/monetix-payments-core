import 'dotenv/config';
import { AUTH_ENV_KEYS, AUTH_ERRORS, AUTH_JWT_RULES } from '../src/common/auth/auth.constants';
import { signMerchantJwt, verifyMerchantJwt } from '../src/common/auth/merchant-jwt';
import {
  DEV_TOKEN_CONFIG,
  DEV_TOKEN_EXIT_CODES,
  DEV_TOKEN_MESSAGES,
} from './generate-dev-token.constants';

/**
 * Genera un JWT HS256 de desarrollo para un comercio usando `JWT_SECRET` del `.env`.
 * Uso: `pnpm run token:dev [merchantId] [ttlSegundos]`.
 *
 * @returns JWT firmado listo para `Authorization: Bearer <token>`.
 */
function generateDevToken(): string {
  const secret = (process.env[AUTH_ENV_KEYS.JWT_SECRET] ?? '').trim();
  if (!secret) {
    throw new Error(AUTH_ERRORS.MISSING_SECRET);
  }
  if (secret.length < AUTH_JWT_RULES.MIN_SECRET_LENGTH) {
    throw new Error(AUTH_ERRORS.WEAK_SECRET);
  }

  const merchantId =
    process.argv[DEV_TOKEN_CONFIG.MERCHANT_ARG_INDEX] ?? DEV_TOKEN_CONFIG.DEFAULT_MERCHANT_ID;
  const rawTtl = process.argv[DEV_TOKEN_CONFIG.TTL_ARG_INDEX];
  const ttlSeconds = rawTtl ? Number.parseInt(rawTtl, 10) : AUTH_JWT_RULES.DEFAULT_TTL_SECONDS;

  const token = signMerchantJwt(merchantId, secret, ttlSeconds);
  verifyMerchantJwt(token, secret);
  return token;
}

try {
  process.stdout.write(`${generateDevToken()}${DEV_TOKEN_CONFIG.NEWLINE}`);
} catch (error: unknown) {
  process.stderr.write(
    `${DEV_TOKEN_MESSAGES.FAILED} ${error instanceof Error ? error.message : String(error)}${DEV_TOKEN_CONFIG.NEWLINE}`,
  );
  process.exit(DEV_TOKEN_EXIT_CODES.ERROR);
}
