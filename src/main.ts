import 'reflect-metadata';
import { type INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module';
import {
  MAIN_DEFAULTS,
  MAIN_ENV_KEYS,
  MAIN_MESSAGES,
  MAIN_VALIDATION_PIPE_OPTIONS,
} from './main.constants';

function parsePort(rawValue: string | number | undefined): number {
  if (typeof rawValue === 'number') {
    return Number.isSafeInteger(rawValue) &&
      rawValue >= MAIN_DEFAULTS.MIN_PORT &&
      rawValue <= MAIN_DEFAULTS.MAX_PORT
      ? rawValue
      : MAIN_DEFAULTS.PORT;
  }

  if (typeof rawValue === 'string' && rawValue.trim().length > 0) {
    const parsed = Number.parseInt(rawValue.trim(), 10);
    return Number.isSafeInteger(parsed) &&
      parsed >= MAIN_DEFAULTS.MIN_PORT &&
      parsed <= MAIN_DEFAULTS.MAX_PORT
      ? parsed
      : MAIN_DEFAULTS.PORT;
  }

  return MAIN_DEFAULTS.PORT;
}

export function configureApp(app: INestApplication): void {
  app.use(helmet());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: MAIN_VALIDATION_PIPE_OPTIONS.WHITELIST,
      forbidNonWhitelisted: MAIN_VALIDATION_PIPE_OPTIONS.FORBID_NON_WHITELISTED,
      transform: MAIN_VALIDATION_PIPE_OPTIONS.TRANSFORM,
    }),
  );
  app.enableShutdownHooks();
}

async function bootstrap(): Promise<void> {
  const logger = new Logger(MAIN_DEFAULTS.LOGGER_CONTEXT);
  const app = await NestFactory.create(AppModule);
  configureApp(app);

  const configService = app.get(ConfigService);
  const port = parsePort(
    configService.get<string>(MAIN_ENV_KEYS.PORT) ?? process.env[MAIN_ENV_KEYS.PORT],
  );
  const host = (
    configService.get<string>(MAIN_ENV_KEYS.HOST) ??
    process.env[MAIN_ENV_KEYS.HOST] ??
    MAIN_DEFAULTS.HOST
  ).trim();

  await app.listen(port, host);
  logger.log(`${MAIN_MESSAGES.LISTENING_PREFIX} http://${host}:${port}`);
}

if (require.main === module) {
  bootstrap().catch((error: unknown) => {
    const logger = new Logger(MAIN_DEFAULTS.LOGGER_CONTEXT);
    const reason = error instanceof Error ? error.message : String(error);
    logger.error(`${MAIN_MESSAGES.BOOTSTRAP_FAILED}: ${reason}`);
    process.exit(1);
  });
}
