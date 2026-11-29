export interface CachedIdempotencyRecord {
  requestHash: string;
  responsePayload: Record<string, unknown>;
}

export interface IdempotencyCachePort {
  get(merchantId: string, idempotencyKey: string): Promise<CachedIdempotencyRecord | null>;
  set(merchantId: string, idempotencyKey: string, record: CachedIdempotencyRecord): Promise<void>;
  acquireLock(merchantId: string, idempotencyKey: string): Promise<boolean>;
  releaseLock(merchantId: string, idempotencyKey: string): Promise<void>;
}
