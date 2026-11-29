import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  SECRETS_DEFAULTS,
  SECRETS_ENV_KEYS,
  SECRETS_ERRORS,
  SECRETS_LOG_MESSAGES,
} from './secrets.constants';

export interface AcquirerSecretMetadata {
  provider: string;
  hasApiKey: boolean;
}

@Injectable()
export class SecretsService {
  private readonly logger = new Logger(SecretsService.name);
  private readonly client: SecretsManagerClient;
  private readonly secretName: string;
  private cachedMetadata: AcquirerSecretMetadata | null = null;

  constructor(@Inject(ConfigService) configService: ConfigService) {
    const region = (
      configService.get<string>(SECRETS_ENV_KEYS.AWS_REGION) ??
      process.env[SECRETS_ENV_KEYS.AWS_REGION] ??
      ''
    ).trim();

    if (!region) {
      throw new Error(SECRETS_ERRORS.MISSING_AWS_REGION);
    }

    this.secretName = (
      configService.get<string>(SECRETS_ENV_KEYS.ACQUIRER_SECRET_NAME) ??
      process.env[SECRETS_ENV_KEYS.ACQUIRER_SECRET_NAME] ??
      ''
    ).trim();

    if (!this.secretName) {
      throw new Error(SECRETS_ERRORS.MISSING_ACQUIRER_SECRET_NAME);
    }

    const endpoint = (
      configService.get<string>(SECRETS_ENV_KEYS.AWS_ENDPOINT_URL) ??
      process.env[SECRETS_ENV_KEYS.AWS_ENDPOINT_URL] ??
      ''
    ).trim();

    const accessKeyId = (
      configService.get<string>(SECRETS_ENV_KEYS.AWS_ACCESS_KEY_ID) ??
      process.env[SECRETS_ENV_KEYS.AWS_ACCESS_KEY_ID] ??
      ''
    ).trim();

    const secretAccessKey = (
      configService.get<string>(SECRETS_ENV_KEYS.AWS_SECRET_ACCESS_KEY) ??
      process.env[SECRETS_ENV_KEYS.AWS_SECRET_ACCESS_KEY] ??
      ''
    ).trim();

    this.client = new SecretsManagerClient({
      region,
      ...(endpoint ? { endpoint } : {}),
      ...(accessKeyId && secretAccessKey ? { credentials: { accessKeyId, secretAccessKey } } : {}),
    });
  }

  /**
   * Recupera y cachea metadatos del secreto del adquirente desde AWS Secrets Manager / LocalStack.
   *
   * @returns Metadatos seguros sin exponer llaves ni secretos en claro en logs.
   */
  public async getAcquirerMetadata(): Promise<AcquirerSecretMetadata> {
    if (this.cachedMetadata) {
      return this.cachedMetadata;
    }

    try {
      const response = await this.client.send(
        new GetSecretValueCommand({ SecretId: this.secretName }),
      );
      const parsed = JSON.parse(response.SecretString ?? '{}') as Record<string, unknown>;
      const provider =
        typeof parsed.provider === 'string' && parsed.provider.trim().length > 0
          ? parsed.provider.trim()
          : SECRETS_DEFAULTS.FALLBACK_PROVIDER;

      this.cachedMetadata = {
        provider,
        hasApiKey: typeof parsed.apiKey === 'string' && parsed.apiKey.length > 0,
      };
      this.logger.log(SECRETS_LOG_MESSAGES.LOADED_SECRET);
      return this.cachedMetadata;
    } catch (error: unknown) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`${SECRETS_LOG_MESSAGES.FALLBACK_ACTIVE_PREFIX} ${reason}`);
      return {
        provider: SECRETS_DEFAULTS.FALLBACK_PROVIDER,
        hasApiKey: false,
      };
    }
  }
}
