import { SetMetadata } from '@nestjs/common';
import { AUTH_HTTP } from './auth.constants';

/**
 * Marca un controlador o handler como público (sin JWT), p. ej. `/health` y `/metrics`.
 *
 * @returns Decorador que registra el metadato `isPublic`.
 */
export function Public(): ReturnType<typeof SetMetadata> {
  return SetMetadata(AUTH_HTTP.IS_PUBLIC_METADATA_KEY, true);
}
