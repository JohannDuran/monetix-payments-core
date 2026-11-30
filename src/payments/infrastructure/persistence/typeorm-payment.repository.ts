import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { MerchantEntity } from '../../../infrastructure/database/entities/merchant.entity';
import { PaymentOrderEntity } from '../../../infrastructure/database/entities/payment-order.entity';
import { PaymentOrder } from '../../domain/payment-order.entity';
import type {
  PaymentRepositoryPort,
  StoredPaymentRecord,
} from '../../domain/ports/payment-repository.port';
import { TYPEORM_PAYMENT_QUERY_OPTIONS } from './typeorm-payment.constants';

/**
 * Convierte una entidad ORM `PaymentOrderEntity` en un registro de dominio hidratado.
 *
 * @param entity - Fila recuperada de PostgreSQL por TypeORM.
 * @returns Registro con la entidad de dominio `PaymentOrder` y su `responsePayload` persistido.
 */
function toStoredRecord(entity: PaymentOrderEntity): StoredPaymentRecord {
  /**
   * Reconstruye en memoria una entidad de negocio a partir de un registro ya guardado en la base de datos, respetando el estado que ya tenía.
   */
  const order = PaymentOrder.rehydrate({
    id: entity.id,
    merchantId: entity.merchantId,
    idempotencyKey: entity.idempotencyKey,
    requestHash: entity.requestHash,
    reference: entity.reference,
    amountCents: entity.amountCents,
    currency: entity.currency,
    cardToken: entity.cardToken,
    status: entity.status,
    acquirerTxId: entity.acquirerTxId,
    failureReason: entity.failureReason,
    createdAt: entity.createdAt,
    updatedAt: entity.updatedAt,
  });

  return {
    order,
    responsePayload: entity.responsePayload,
  };
}

@Injectable()
export class TypeOrmPaymentRepository implements PaymentRepositoryPort {
  constructor(
    @InjectRepository(PaymentOrderEntity)
    private readonly paymentOrderRepo: Repository<PaymentOrderEntity>,
    @InjectRepository(MerchantEntity)
    private readonly merchantRepo: Repository<MerchantEntity>,
  ) {}

  /**
   * Comprueba si el comercio existe en PostgreSQL y se encuentra activo para procesar cobros.
   *
   * @param merchantId - Identificador UUID del comercio.
   * @returns `true` cuando el comercio existe y tiene `isActive = true`.
   */
  public async merchantExistsAndIsActive(merchantId: string): Promise<boolean> {
    return this.merchantRepo.exists({
      where: {
        id: merchantId,
        isActive: TYPEORM_PAYMENT_QUERY_OPTIONS.MERCHANT_ACTIVE,
      },
    });
  }

  /**
   * Busca una orden de pago por su identificador UUID.
   *
   * @param paymentId - Identificador UUID de la orden.
   * @returns Registro almacenado o `null` si no existe.
   */
  public async findById(paymentId: string): Promise<StoredPaymentRecord | null> {
    const entity = await this.paymentOrderRepo.findOne({ where: { id: paymentId } });
    return entity ? toStoredRecord(entity) : null;
  }

  /**
   * Busca una orden por la llave única de idempotencia `(merchantId, idempotencyKey)`.
   *
   * @param merchantId - Identificador UUID del comercio.
   * @param idempotencyKey - Valor del encabezado HTTP `Idempotency-Key`.
   * @returns Registro almacenado o `null` si nunca se registró esa llave.
   */
  public async findByMerchantAndIdempotencyKey(
    merchantId: string,
    idempotencyKey: string,
  ): Promise<StoredPaymentRecord | null> {
    const entity = await this.paymentOrderRepo.findOne({
      where: { merchantId, idempotencyKey },
    });
    return entity ? toStoredRecord(entity) : null;
  }

  /**
   * Inserta una orden nueva en estado `PENDING` antes de invocar al adquirente.
   *
   * Usa `insert` (y no `save`) para que el índice único `(merchant_id, idempotency_key)` de
   * PostgreSQL arbitre las peticiones concurrentes sin un `SELECT` previo vulnerable a carreras.
   *
   * @param order - Entidad de dominio recién creada.
   */
  public async createPending(order: PaymentOrder): Promise<void> {
    const snapshot = order.toSnapshot();

    await this.paymentOrderRepo.insert({
      id: snapshot.id,
      merchantId: snapshot.merchantId,
      idempotencyKey: snapshot.idempotencyKey,
      requestHash: snapshot.requestHash,
      reference: snapshot.reference,
      amountCents: snapshot.amountCents,
      currency: snapshot.currency,
      cardToken: snapshot.cardToken,
      status: snapshot.status,
      acquirerTxId: snapshot.acquirerTxId,
      failureReason: snapshot.failureReason,
      responsePayload: null,
      createdAt: snapshot.createdAt,
      updatedAt: snapshot.updatedAt,
    });
  }

  /**
   * Actualiza el estado de la orden junto con su snapshot de respuesta JSONB, sin tocar monto ni token.
   *
   * @param order - Entidad de dominio con su estado actualizado.
   * @param responsePayload - Respuesta serializada para replays idempotentes futuros.
   */
  public async saveWithResponse(
    order: PaymentOrder,
    responsePayload: Record<string, unknown>,
  ): Promise<void> {
    const snapshot = order.toSnapshot();

    await this.paymentOrderRepo.update({ id: snapshot.id }, {
      status: snapshot.status,
      acquirerTxId: snapshot.acquirerTxId,
      failureReason: snapshot.failureReason,
      responsePayload,
      updatedAt: snapshot.updatedAt,
    } as QueryDeepPartialEntity<PaymentOrderEntity>);
  }
}
