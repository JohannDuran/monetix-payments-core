import * as crypto from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type {
  AcquirerChargeOutcome,
  AcquirerChargeRequest,
  AcquirerClientPort,
  AcquirerReversalRequest,
  AcquirerReversalResult,
} from '../../domain/ports/acquirer-client.port';
import { SecretsService } from './secrets.service';
import {
  SIMULATED_ACQUIRER_CONFIG,
  SIMULATED_ACQUIRER_REASONS,
} from './simulated-acquirer.constants';

/**
 * Suspende la ejecución durante los milisegundos indicados soportando cancelación por `AbortSignal`.
 *
 * @param ms - Duración de espera en milisegundos.
 * @param signal - Señal opcional para cancelar el temporizador sin fugas de handles.
 * @returns Promesa que resuelve al transcurrir el tiempo o al abortarse.
 */
function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      resolve();
    }, ms);

    if (signal) {
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true },
      );
    }
  });
}

@Injectable()
export class SimulatedAcquirerClient implements AcquirerClientPort {
  constructor(@Inject(SecretsService) private readonly secretsService: SecretsService) {}

  /**
   * Simula el envío de un cobro al adquirente aplicando un timeout estricto (por defecto 5 segundos).
   *
   * @param request - Datos del cobro (solo `cardToken` opaco, nunca PAN ni datos sensibles).
   * @param timeoutMs - Límite máximo de espera en milisegundos.
   * @returns Resultado `APPROVED`, `DECLINED` o `TIMEOUT`.
   */
  public async charge(
    request: AcquirerChargeRequest,
    timeoutMs: number,
  ): Promise<AcquirerChargeOutcome> {
    await this.secretsService.getAcquirerMetadata();

    const controller = new AbortController();
    let timeoutHandle: NodeJS.Timeout | undefined;

    const timeoutPromise = new Promise<AcquirerChargeOutcome>((resolve) => {
      timeoutHandle = setTimeout(() => {
        controller.abort();
        resolve({
          outcome: 'TIMEOUT',
          reason: SIMULATED_ACQUIRER_REASONS.TIMEOUT,
        });
      }, timeoutMs);
    });

    const chargePromise = this.simulateRemoteCharge(request, controller.signal);

    try {
      return await Promise.race([chargePromise, timeoutPromise]);
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
      }
      controller.abort();
    }
  }

  /**
   * Simula el envío de un reverso (equivalente conceptual a MTI 0400/0420) al adquirente.
   *
   * @param _request - Datos del pago pendiente de reverso.
   * @returns Confirmación del reverso con su identificador simulado.
   */
  public async reverse(_request: AcquirerReversalRequest): Promise<AcquirerReversalResult> {
    await delay(SIMULATED_ACQUIRER_CONFIG.REVERSAL_LATENCY_MS);

    return {
      reversed: true,
      acquirerReversalId: `${SIMULATED_ACQUIRER_CONFIG.REVERSAL_ID_PREFIX}${crypto.randomUUID()}`,
    };
  }

  /**
   * Ejecuta la latencia y respuesta simulada según el prefijo del `cardToken`.
   *
   * @param request - Solicitud de cobro al adquirente.
   * @param signal - Señal de aborto para liberar el temporizador si vence el timeout.
   * @returns Resultado de autorización simulado.
   */
  private async simulateRemoteCharge(
    request: AcquirerChargeRequest,
    signal: AbortSignal,
  ): Promise<AcquirerChargeOutcome> {
    const isTimeoutToken = request.cardToken.startsWith(
      SIMULATED_ACQUIRER_CONFIG.TIMEOUT_TOKEN_PREFIX,
    );
    const latencyMs = isTimeoutToken
      ? SIMULATED_ACQUIRER_CONFIG.TIMEOUT_SIMULATED_LATENCY_MS
      : SIMULATED_ACQUIRER_CONFIG.NORMAL_LATENCY_MS;

    await delay(latencyMs, signal);

    if (signal.aborted) {
      return {
        outcome: 'TIMEOUT',
        reason: SIMULATED_ACQUIRER_REASONS.TIMEOUT,
      };
    }

    if (request.cardToken.startsWith(SIMULATED_ACQUIRER_CONFIG.DECLINE_TOKEN_PREFIX)) {
      return {
        outcome: 'DECLINED',
        reason: SIMULATED_ACQUIRER_REASONS.DECLINED,
        acquirerTxId: `${SIMULATED_ACQUIRER_CONFIG.TX_ID_PREFIX}${crypto.randomUUID()}`,
      };
    }

    return {
      outcome: 'APPROVED',
      acquirerTxId: `${SIMULATED_ACQUIRER_CONFIG.TX_ID_PREFIX}${crypto.randomUUID()}`,
    };
  }
}
