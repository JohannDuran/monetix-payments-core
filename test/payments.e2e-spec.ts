import 'dotenv/config';
import * as crypto from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import Redis from 'ioredis';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { signMerchantJwt } from '../src/common/auth/merchant-jwt';
import { AccountEntity } from '../src/infrastructure/database/entities/account.entity';
import { MerchantEntity } from '../src/infrastructure/database/entities/merchant.entity';
import { configureApp } from '../src/main';
import { DOMAIN_PAYMENT_STATUS } from '../src/payments/domain/payment.constants';
import {
  E2E_AMOUNTS,
  E2E_ENV_KEYS,
  E2E_HEADERS,
  E2E_IDS,
  E2E_PAYLOADS,
  E2E_ROUTES,
  E2E_TIMINGS,
  E2E_TOKENS,
} from './payments.e2e.constants';

/**
 * Pausa asíncrona utilizada para hacer polling controlado de estados asíncronos (BullMQ/Kafka).
 *
 * @param ms - Milisegundos a esperar.
 * @returns Promesa resuelta al finalizar la espera.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Asegura de forma idempotente la existencia del comercio demo y su cuenta MXN antes de la suite E2E.
 *
 * @param dataSource - `DataSource` activo de TypeORM conectado a PostgreSQL.
 */
async function ensureDemoMerchantSeeded(dataSource: DataSource): Promise<void> {
  await dataSource.transaction(async (manager) => {
    await manager
      .createQueryBuilder()
      .insert()
      .into(MerchantEntity)
      .values({
        id: E2E_IDS.DEMO_MERCHANT_ID,
        code: E2E_IDS.DEMO_MERCHANT_CODE,
        name: E2E_IDS.DEMO_MERCHANT_NAME,
        currency: E2E_PAYLOADS.CURRENCY,
        isActive: true,
      })
      .orIgnore()
      .execute();

    await manager
      .createQueryBuilder()
      .insert()
      .into(AccountEntity)
      .values({
        id: E2E_IDS.DEMO_ACCOUNT_ID,
        merchantId: E2E_IDS.DEMO_MERCHANT_ID,
        code: E2E_IDS.DEMO_ACCOUNT_CODE,
        name: E2E_IDS.DEMO_ACCOUNT_NAME,
        currency: E2E_PAYLOADS.CURRENCY,
        availableCents: E2E_AMOUNTS.INITIAL_BALANCE_CENTS,
        pendingCents: E2E_AMOUNTS.INITIAL_BALANCE_CENTS,
      })
      .orIgnore()
      .execute();
  });
}

describe('Monetix Payments & Settlement (E2E)', () => {
  jest.setTimeout(E2E_TIMINGS.JEST_TIMEOUT_MS);

  let app: INestApplication;
  let redis: Redis;
  let demoAuth: string;
  let missingMerchantAuth: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();

    const dataSource = app.get(DataSource);
    await ensureDemoMerchantSeeded(dataSource);

    const redisUrl = process.env[E2E_ENV_KEYS.REDIS_URL];
    if (!redisUrl) {
      throw new Error(`${E2E_ENV_KEYS.REDIS_URL} is required to run E2E suite.`);
    }
    redis = new Redis(redisUrl);

    const jwtSecret = process.env[E2E_ENV_KEYS.JWT_SECRET];
    if (!jwtSecret) {
      throw new Error(`${E2E_ENV_KEYS.JWT_SECRET} is required to run E2E suite.`);
    }
    const demoToken = signMerchantJwt(E2E_IDS.DEMO_MERCHANT_ID, jwtSecret);
    const missingMerchantToken = signMerchantJwt(E2E_IDS.MISSING_MERCHANT_ID, jwtSecret);
    demoAuth = `${E2E_HEADERS.BEARER_PREFIX}${demoToken}`;
    missingMerchantAuth = `${E2E_HEADERS.BEARER_PREFIX}${missingMerchantToken}`;
  });

  afterAll(async () => {
    if (redis) {
      await redis.quit();
    }
    if (app) {
      await app.close();
    }
  });

  it('GET /health responde 200 OK y propaga x-trace-id', async () => {
    const response = await request(app.getHttpServer())
      .get(E2E_ROUTES.HEALTH)
      .set(E2E_HEADERS.TRACE_ID, E2E_IDS.TRACE_ID)
      .expect(200);

    expect(response.headers[E2E_HEADERS.TRACE_ID]).toBe(E2E_IDS.TRACE_ID);
    expect(response.body.status).toBe('ok');
    expect(response.body.checks.database).toBe('up');
  });

  it('POST /v1/payments devuelve 401 sin bearer token o con token inválido', async () => {
    await request(app.getHttpServer())
      .post(E2E_ROUTES.PAYMENTS)
      .set(E2E_HEADERS.IDEMPOTENCY_KEY, `${E2E_PAYLOADS.IDEMPOTENCY_PREFIX}${crypto.randomUUID()}`)
      .send({})
      .expect(401);

    await request(app.getHttpServer())
      .get(
        `${E2E_ROUTES.MERCHANTS_PREFIX}/${E2E_IDS.DEMO_MERCHANT_ID}/${E2E_ROUTES.BALANCE_SUFFIX}`,
      )
      .set(E2E_HEADERS.AUTHORIZATION, `${E2E_HEADERS.BEARER_PREFIX}not-a-jwt`)
      .expect(401);
  });

  it('devuelve 403 si el token es de otro comercio', async () => {
    await request(app.getHttpServer())
      .post(E2E_ROUTES.PAYMENTS)
      .set(E2E_HEADERS.AUTHORIZATION, missingMerchantAuth)
      .set(E2E_HEADERS.IDEMPOTENCY_KEY, `${E2E_PAYLOADS.IDEMPOTENCY_PREFIX}${crypto.randomUUID()}`)
      .send({
        merchantId: E2E_IDS.DEMO_MERCHANT_ID,
        amount: E2E_AMOUNTS.VALID_CENTS,
        currency: E2E_PAYLOADS.CURRENCY,
        reference: `${E2E_PAYLOADS.REFERENCE_PREFIX}FORBIDDEN`,
        cardToken: E2E_TOKENS.APPROVED_SANDBOX,
      })
      .expect(403);

    await request(app.getHttpServer())
      .get(
        `${E2E_ROUTES.MERCHANTS_PREFIX}/${E2E_IDS.DEMO_MERCHANT_ID}/${E2E_ROUTES.BALANCE_SUFFIX}`,
      )
      .set(E2E_HEADERS.AUTHORIZATION, missingMerchantAuth)
      .expect(403);
  });

  it('POST /v1/payments devuelve 400 con traceId si falta Idempotency-Key', async () => {
    const response = await request(app.getHttpServer())
      .post(E2E_ROUTES.PAYMENTS)
      .set(E2E_HEADERS.AUTHORIZATION, demoAuth)
      .set(E2E_HEADERS.TRACE_ID, E2E_IDS.TRACE_ID)
      .send({
        merchantId: E2E_IDS.DEMO_MERCHANT_ID,
        amount: E2E_AMOUNTS.VALID_CENTS,
        currency: E2E_PAYLOADS.CURRENCY,
        reference: `${E2E_PAYLOADS.REFERENCE_PREFIX}NO-KEY`,
        cardToken: E2E_TOKENS.APPROVED_SANDBOX,
      })
      .expect(400);

    expect(response.body.traceId).toBe(E2E_IDS.TRACE_ID);
  });

  it('POST /v1/payments devuelve 400 si amount trae punto decimal (250.00)', async () => {
    const rawDecimalJson = `{"merchantId":"${E2E_IDS.DEMO_MERCHANT_ID}","amount":${E2E_AMOUNTS.RAW_DECIMAL_AMOUNT},"currency":"${E2E_PAYLOADS.CURRENCY}","reference":"${E2E_PAYLOADS.REFERENCE_PREFIX}DEC","cardToken":"${E2E_TOKENS.APPROVED_SANDBOX}"}`;

    await request(app.getHttpServer())
      .post(E2E_ROUTES.PAYMENTS)
      .set(E2E_HEADERS.AUTHORIZATION, demoAuth)
      .set(E2E_HEADERS.CONTENT_TYPE, E2E_HEADERS.APPLICATION_JSON)
      .set(E2E_HEADERS.IDEMPOTENCY_KEY, `${E2E_PAYLOADS.IDEMPOTENCY_PREFIX}${crypto.randomUUID()}`)
      .send(rawDecimalJson)
      .expect(400);
  });

  it('POST /v1/payments devuelve 400 ante campos no permitidos o cardToken con formato PAN', async () => {
    await request(app.getHttpServer())
      .post(E2E_ROUTES.PAYMENTS)
      .set(E2E_HEADERS.AUTHORIZATION, demoAuth)
      .set(E2E_HEADERS.IDEMPOTENCY_KEY, `${E2E_PAYLOADS.IDEMPOTENCY_PREFIX}${crypto.randomUUID()}`)
      .send({
        merchantId: E2E_IDS.DEMO_MERCHANT_ID,
        amount: E2E_AMOUNTS.VALID_CENTS,
        currency: E2E_PAYLOADS.CURRENCY,
        reference: `${E2E_PAYLOADS.REFERENCE_PREFIX}EXTRA`,
        cardToken: E2E_TOKENS.APPROVED_SANDBOX,
        [E2E_TOKENS.FORBIDDEN_EXTRA_FIELD]: E2E_TOKENS.PAN_LIKE_INVALID,
      })
      .expect(400);

    await request(app.getHttpServer())
      .post(E2E_ROUTES.PAYMENTS)
      .set(E2E_HEADERS.AUTHORIZATION, demoAuth)
      .set(E2E_HEADERS.IDEMPOTENCY_KEY, `${E2E_PAYLOADS.IDEMPOTENCY_PREFIX}${crypto.randomUUID()}`)
      .send({
        merchantId: E2E_IDS.DEMO_MERCHANT_ID,
        amount: E2E_AMOUNTS.VALID_CENTS,
        currency: E2E_PAYLOADS.CURRENCY,
        reference: `${E2E_PAYLOADS.REFERENCE_PREFIX}PAN`,
        cardToken: E2E_TOKENS.PAN_LIKE_INVALID,
      })
      .expect(400);
  });

  it('POST /v1/payments devuelve 404 si el comercio no existe', async () => {
    await request(app.getHttpServer())
      .post(E2E_ROUTES.PAYMENTS)
      .set(E2E_HEADERS.AUTHORIZATION, missingMerchantAuth)
      .set(E2E_HEADERS.IDEMPOTENCY_KEY, `${E2E_PAYLOADS.IDEMPOTENCY_PREFIX}${crypto.randomUUID()}`)
      .send({
        merchantId: E2E_IDS.MISSING_MERCHANT_ID,
        amount: E2E_AMOUNTS.VALID_CENTS,
        currency: E2E_PAYLOADS.CURRENCY,
        reference: `${E2E_PAYLOADS.REFERENCE_PREFIX}404`,
        cardToken: E2E_TOKENS.APPROVED_SANDBOX,
      })
      .expect(404);
  });

  it('sobrevive a redis.flushall() devolviendo 200 sin doble cobro y 422 si cambia el payload', async () => {
    const idempotencyKey = `${E2E_PAYLOADS.IDEMPOTENCY_PREFIX}${crypto.randomUUID()}`;
    const payload = {
      merchantId: E2E_IDS.DEMO_MERCHANT_ID,
      amount: E2E_AMOUNTS.VALID_CENTS,
      currency: E2E_PAYLOADS.CURRENCY,
      reference: `${E2E_PAYLOADS.REFERENCE_PREFIX}REPLAY`,
      cardToken: E2E_TOKENS.APPROVED_SANDBOX,
    };

    const created = await request(app.getHttpServer())
      .post(E2E_ROUTES.PAYMENTS)
      .set(E2E_HEADERS.AUTHORIZATION, demoAuth)
      .set(E2E_HEADERS.IDEMPOTENCY_KEY, idempotencyKey)
      .set(E2E_HEADERS.TRACE_ID, E2E_IDS.TRACE_ID)
      .send(payload)
      .expect(201);

    expect(created.body.status).toBe(DOMAIN_PAYMENT_STATUS.APPROVED);
    expect(created.body.amount).toBe(E2E_AMOUNTS.VALID_CENTS_STRING);

    await redis.flushall();

    const replayed = await request(app.getHttpServer())
      .post(E2E_ROUTES.PAYMENTS)
      .set(E2E_HEADERS.AUTHORIZATION, demoAuth)
      .set(E2E_HEADERS.IDEMPOTENCY_KEY, idempotencyKey)
      .send(payload)
      .expect(200);

    expect(replayed.headers[E2E_HEADERS.IDEMPOTENCY_REPLAYED]).toBe('true');
    expect(replayed.body.id).toBe(created.body.id);

    await request(app.getHttpServer())
      .post(E2E_ROUTES.PAYMENTS)
      .set(E2E_HEADERS.AUTHORIZATION, demoAuth)
      .set(E2E_HEADERS.IDEMPOTENCY_KEY, idempotencyKey)
      .send({
        ...payload,
        amount: E2E_AMOUNTS.CONFLICT_CENTS,
      })
      .expect(422);
  });

  it('marca PENDING_REVERSAL tras timeout > 5s y transiciona a REVERSED vía BullMQ', async () => {
    const idempotencyKey = `${E2E_PAYLOADS.IDEMPOTENCY_PREFIX}${crypto.randomUUID()}`;

    const created = await request(app.getHttpServer())
      .post(E2E_ROUTES.PAYMENTS)
      .set(E2E_HEADERS.AUTHORIZATION, demoAuth)
      .set(E2E_HEADERS.IDEMPOTENCY_KEY, idempotencyKey)
      .send({
        merchantId: E2E_IDS.DEMO_MERCHANT_ID,
        amount: E2E_AMOUNTS.TIMEOUT_CENTS,
        currency: E2E_PAYLOADS.CURRENCY,
        reference: `${E2E_PAYLOADS.REFERENCE_PREFIX}TIMEOUT`,
        cardToken: E2E_TOKENS.TIMEOUT_SANDBOX,
      })
      .expect(201);

    expect(created.body.status).toBe(DOMAIN_PAYMENT_STATUS.PENDING_REVERSAL);

    const paymentId: string = created.body.id;
    const deadline = Date.now() + E2E_TIMINGS.REVERSAL_MAX_WAIT_MS;
    let currentStatus: string = created.body.status;

    while (Date.now() < deadline && currentStatus !== DOMAIN_PAYMENT_STATUS.REVERSED) {
      await sleep(E2E_TIMINGS.POLL_INTERVAL_MS);
      const check = await request(app.getHttpServer())
        .get(`${E2E_ROUTES.PAYMENTS}/${paymentId}`)
        .set(E2E_HEADERS.AUTHORIZATION, demoAuth)
        .expect(200);
      currentStatus = check.body.status;
    }

    expect(currentStatus).toBe(DOMAIN_PAYMENT_STATUS.REVERSED);
  });

  it('GET /v1/merchants/:merchantId/balance devuelve 200 con saldo en centavos enteros', async () => {
    const response = await request(app.getHttpServer())
      .get(
        `${E2E_ROUTES.MERCHANTS_PREFIX}/${E2E_IDS.DEMO_MERCHANT_ID}/${E2E_ROUTES.BALANCE_SUFFIX}`,
      )
      .set(E2E_HEADERS.AUTHORIZATION, demoAuth)
      .expect(200);

    expect(response.body.merchantId).toBe(E2E_IDS.DEMO_MERCHANT_ID);
    expect(Array.isArray(response.body.accounts)).toBe(true);
    expect(response.body.accounts.length).toBeGreaterThanOrEqual(1);
    expect(/^\d+$/.test(response.body.accounts[0].availableCents)).toBe(true);
  });
});
