# Monetix Payments Core

Core de procesamiento de pagos idempotente diseñado con **Arquitectura Hexagonal (Ports & Adapters)**, separación **CQRS** (Commands vs Queries), manejo estricto de montos en **centavos enteros (`bigint`)** y controles de seguridad alineados a **PCI-DSS v4.0.1** y **OWASP API Top 10**.

---

## 1. Stack Tecnológico

- **Backend**: NestJS 11, TypeScript, Node.js (v20+ / v24), `class-validator`, `helmet`, `@nestjs/throttler`.
- **Persistencia**: PostgreSQL 16 + **TypeORM** (`synchronize: false`, migraciones versionadas reversibles).
- **Idempotencia y Colas**: Redis 7 (`ioredis` para caché + lock distribuido `SET NX PX`) y **BullMQ** (reversos asíncronos deduplicados por `jobId` con backoff exponencial).
- **Mensajería**: Apache Kafka (`kafkajs`, productor idempotente, `allowAutoTopicCreation: false`, particionado por `merchantId`, aprovisionamiento explícito vía Docker init en local y Terraform para AWS MSK en producción).
- **Gestión de Secretos**: AWS Secrets Manager (`@aws-sdk/client-secrets-manager`, emulado en local con LocalStack en región `mx-central-1`).
- **Observabilidad y Calidad**: `/health`, `/metrics` (Prometheus con `prom-client`), Biome, validador AST de TSDoc (`scripts/check-tsdoc.ts`), Husky (`pre-commit`, `commit-msg`, `pre-push`), Semgrep PCI-DSS y Jest.

---

## 2. Arquitectura y Flujo de Cobro

```text
/src
├── common/                      # Sanitizador PCI-DSS y filtro global de excepciones HTTP
├── infrastructure/database/     # TypeORM DataSource, entidades, migraciones y DatabaseModule
├── observability/               # /health (PostgreSQL), /metrics (Prometheus) e interceptor HTTP
├── payments/
│   ├── domain/                  # 100% TypeScript puro (0 imports de infraestructura), VOs y puertos
│   ├── application/             # Casos de uso (CreatePayment, ReversePayment) y Query (GetPayment)
│   └── infrastructure/          # Adaptadores: TypeORM, Redis, BullMQ, Kafka, HTTP, Secrets y Logger
└── settlement/                  # Consumidor idempotente de payment.status-changed y saldos (en curso)
```

```mermaid
flowchart LR
  Client["Comercio / Cliente"] -->|"POST /v1/payments + Idempotency-Key"| API["PaymentsController (NestJS)"]
  API --> UC["CreatePaymentUseCase"]
  UC -->|"1. Replay / Lock NX"| Redis["Redis 7"]
  UC -->|"2. Fuente de verdad + request_hash"| PG["PostgreSQL 16 (TypeORM)"]
  UC -->|"3. Cobro (timeout 5s)"| Acq["SimulatedAcquirerClient"]
  Acq -->|"APPROVED / DECLINED"| Kafka["Kafka: payment.status-changed"]
  Acq -->|"TIMEOUT > 5s -> PENDING_REVERSAL"| Bull["BullMQ Queue (jobId = paymentId)"]
  Bull -->|"Reverso asíncrono -> REVERSED"| Kafka
  Kafka -->|"At-least-once"| Settlement["Settlement Consumer (idempotente)"]
```

---

## 3. Seguridad, PCI-DSS v4.0.1 y Configuración Fail-Fast

- **Cero datos sensibles de tarjeta (SAD)**: el contrato solo acepta `cardToken` opaco (`tok_...`). El Value Object `CardToken` rechaza cualquier secuencia similar a un PAN (13–19 dígitos) y `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`) bloquea cualquier propiedad extra no declarada.
- **Cero punto flotante para dinero**: todos los montos se reciben como enteros en centavos (`25000` = \$250.00 MXN) y se manejan en dominio y PostgreSQL como `bigint` / `BIGINT`.
- **Logs sanitizados**: `sanitizeForLogs` y `sanitizeTextForLogs` redactan claves sensibles y cualquier secuencia de 13–19 dígitos antes de emitir logs o respuestas. Los errores `500` siempre devuelven `"Internal server error"` sin filtrar detalles internos.
- **Fail-Fast (12-Factor App)**: ningún adaptador tiene hosts, brokers, regiones ni secretos hardcodeados. Si falta una variable crítica (`DATABASE_URL`, `REDIS_URL`, `REVERSAL_QUEUE_NAME`, `KAFKA_BROKERS`, `KAFKA_CLIENT_ID`, `AWS_REGION`, `ACQUIRER_SECRET_NAME`), la aplicación falla al arrancar con un error explícito.
- **Zero secrets en Git**: `.env` está ignorado en `.gitignore`; cualquier ejemplo en este README usa exclusivamente valores *dummy*.

---

## 4. Arranque en Local

### Requisitos
- Node.js 20+ (probado en Node 24) y `pnpm`
- Docker / OrbStack con Docker Compose

### Paso 1 — Configurar variables de entorno (valores *dummy* para desarrollo local)
Copia la plantilla y completa con tus credenciales locales de prueba:

```bash
cp .env.example .env
```

Ejemplo de estructura en `.env` (usa únicamente credenciales *dummy* en local):

```dotenv
PORT=3000
NODE_ENV=development

# PostgreSQL (TypeORM + pg)
DATABASE_URL="postgresql://<DUMMY_DB_USER>:<DUMMY_DB_PASSWORD>@127.0.0.1:5432/monetix_payments?schema=public"
DB_POOL_MAX=10
DB_POOL_IDLE_TIMEOUT_MS=30000
DB_POOL_CONNECTION_TIMEOUT_MS=5000

# Redis (idempotencia / locks)
REDIS_URL="redis://127.0.0.1:6379"

# Kafka (tópicos aprovisionados por init/IaC, sin auto-creación)
KAFKA_BROKERS="127.0.0.1:9092"
KAFKA_CLIENT_ID="monetix-payments-core"
KAFKA_ALLOW_AUTO_TOPIC_CREATION="false"

# BullMQ (cola de reversos)
REVERSAL_QUEUE_NAME="monetix-payment-reversals"

# LocalStack Secrets Manager (valores dummy exclusivos para entorno local)
AWS_REGION="mx-central-1"
AWS_ENDPOINT_URL="http://127.0.0.1:4566"
AWS_ACCESS_KEY_ID="dummy_local_key"
AWS_SECRET_ACCESS_KEY="dummy_local_secret"
ACQUIRER_SECRET_NAME="monetix/local/payments/acquirer"
```

### Paso 2 — Instalar dependencias, levantar infraestructura y aplicar migraciones

```bash
pnpm install
docker compose up -d
pnpm run migration:run
pnpm run migration:show
```

### Paso 3 — Levantar el servidor en desarrollo

```bash
pnpm run start:dev
```

---

## 5. Pruebas y Validación

### 5.1 Pipeline de verificación automática (local y `pre-push`)

Ejecuta en un solo comando Biome (lint/format), validador AST de TSDoc, compilación TypeScript, suite unitaria Jest y auditoría completa de CVEs desde nivel `low`:

```bash
pnpm run check
```

Para auto-formatear antes de validar:

```bash
pnpm run check:fix
```

Comandos individuales disponibles:
- `pnpm run lint` — verifica estilo, `noConsoleLog` y `noExplicitAny` con Biome.
- `pnpm run check:tsdoc` — garantiza que ninguna función o método en `/src` carezca de bloque TSDoc.
- `pnpm run build` — compila TypeScript hacia `/dist`.
- `pnpm run test:unit` — ejecuta las pruebas unitarias (`/test/payments.unit.spec.ts`).
- `pnpm run audit:all` — ejecuta `pnpm audit --audit-level=low` (0 vulnerabilidades permitidas).

---

### 5.2 Pruebas manuales locales con `curl`

Con el servidor levantado (`pnpm run start:dev`), puedes validar cada regla de negocio y seguridad directamente:

#### 1. Healthcheck y cabeceras de seguridad (`helmet`)
- **Para qué sirve**: comprobar que la API responde, PostgreSQL acepta conexiones (`SELECT 1`) y `helmet` aplica cabeceras de endurecimiento HTTP.
```bash
curl -i http://127.0.0.1:3000/health
```
- **Respuesta esperada**: `HTTP/1.1 200 OK`, cabeceras `X-Content-Type-Options: nosniff` / `X-Frame-Options: SAMEORIGIN`, y cuerpo:
```json
{"status":"ok","service":"monetix-payments-core","timestamp":"...","checks":{"database":"up"}}
```

#### 2. Métricas Prometheus
- **Para qué sirve**: verificar que `MetricsInterceptor` y `MetricsService` registran conteo e histograma de latencia HTTP.
```bash
curl -s http://127.0.0.1:3000/metrics | grep -E "monetix_http_(requests_total|request_duration_seconds_count)"
```
- **Respuesta esperada**: `HTTP/1.1 200 OK` (`Content-Type: text/plain`) con las series `monetix_http_requests_total` y `monetix_http_request_duration_seconds_count`.

#### 3. Rechazo `400` cuando falta el encabezado `Idempotency-Key`
- **Para qué sirve**: confirmar que ningún cobro puede procesarse sin llave de idempotencia obligatoria.
```bash
curl -i -X POST http://127.0.0.1:3000/v1/payments \
  -H "Content-Type: application/json" \
  -d '{"merchantId":"22222222-2222-4222-8222-222222222222","amount":25000,"currency":"MXN","reference":"ORD-001","cardToken":"tok_visa_sandbox_4242"}'
```
- **Respuesta esperada**: `HTTP/1.1 400 Bad Request`:
```json
{"statusCode":400,"error":"Bad Request","message":"Header Idempotency-Key is required.","path":"/v1/payments","timestamp":"..."}
```

#### 4. Rechazo `400` ante monto con decimales o propiedades no permitidas (`forbidNonWhitelisted`)
- **Para qué sirve**: verificar que el sistema rechaza montos flotantes (solo centavos enteros) y cualquier campo fuera del contrato DTO (protección PCI-DSS y mass-assignment).
```bash
curl -i -X POST http://127.0.0.1:3000/v1/payments \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: test-bad-001" \
  -d '{"merchantId":"22222222-2222-4222-8222-222222222222","amount":250.50,"currency":"MXN","reference":"ORD-001","cardToken":"tok_visa_sandbox_4242"}'
```
- **Respuesta esperada**: `HTTP/1.1 400 Bad Request` con `"amount must be an integer number"` en `message`.

#### 5. Rechazo `404` cuando el comercio no existe o está inactivo
- **Para qué sirve**: validar integridad referencial contra PostgreSQL y mensaje neutro anti-enumeración (OWASP API1).
```bash
curl -i -X POST http://127.0.0.1:3000/v1/payments \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: test-404-001" \
  -d '{"merchantId":"22222222-2222-4222-8222-222222222222","amount":25000,"currency":"MXN","reference":"ORD-001","cardToken":"tok_visa_sandbox_4242"}'
```
- **Respuesta esperada**: `HTTP/1.1 404 Not Found`:
```json
{"statusCode":404,"error":"Not Found","message":"Merchant does not exist or is inactive.","path":"/v1/payments","timestamp":"..."}
```

#### 6. Flujo completo (una vez ejecutado el seed de comercio demo y los tópicos Kafka)
- **Cobro aprobado (`201 Created`)**: mismo payload anterior con comercio sembrado → `status: "APPROVED"`, `amount: "25000"` y evento `payment.status-changed` en Kafka.
- **Replay idempotente (`200 OK`)**: repetir exactamente el mismo `curl` con la misma `Idempotency-Key` → devuelve el mismo `id` con header `X-Idempotency-Replayed: true` sin volver a cobrar.
- **Conflicto de payload (`422 Unprocessable Entity`)**: repetir la misma `Idempotency-Key` cambiando `amount` (ej. `99900`) → `HTTP/1.1 422 Unprocessable Entity` (`Idempotency-Key was already used with a different request payload.`).
- **Timeout > 5s y reverso asíncrono**: usar `"cardToken": "tok_timeout_sandbox"` → responde `status: "PENDING_REVERSAL"` a los 5 segundos y agenda el job en BullMQ; al consultar `GET /v1/payments/<id>` tras ~2 segundos responde `status: "REVERSED"`.

---

### 5.3 Integración en pruebas automáticas E2E (`Supertest + Jest`)

**Sí es válido y es una práctica recomendada en producción** convertir exactamente estos escenarios `curl` en pruebas de integración automatizadas (`/test/payments.e2e-spec.ts` ejecutables con `pnpm run test:e2e`):
- Las pruebas **unitarias** (`/test/payments.unit.spec.ts`) validan en < 2 segundos el dominio y los casos de uso con puertos mockeados.
- Las pruebas **E2E** (`/test/payments.e2e-spec.ts` con `supertest`) levantan `AppModule` real con `ValidationPipe`, `helmet`, `GlobalHttpExceptionFilter`, PostgreSQL, Redis y BullMQ, verificando automáticamente en cada cambio los códigos `400`, `404`, `201`, `200` (tras `redis.flushall()`), `422` y el timeout `PENDING_REVERSAL` → `REVERSED`.

---

## 6. Supuestos Técnicos y Uso de Herramientas de IA

### Supuestos tomados
1. **Unidad monetaria**: el campo `amount` de `POST /v1/payments` se recibe como entero en centavos (ej. `25000` = \$250.00 MXN) y se persiste como `BIGINT` para eliminar errores de redondeo de punto flotante.
2. **Idempotencia en dos niveles**: Redis acelera los replays y provee lock distribuido (`SET NX PX`), mientras PostgreSQL (`UNIQUE(merchant_id, idempotency_key)` + `request_hash` SHA-256 + `response_payload` JSONB) actúa como fuente de verdad duradera si Redis falla o se reinicia.
3. **Reversos asíncronos**: en lugar de `setTimeout` en memoria (que se perdería si el contenedor reinicia), los reversos por timeout se agendan en **BullMQ** usando `jobId = paymentId` (deduplicación entre réplicas) y reintentos con backoff exponencial.
4. **Tópicos Kafka**: `allowAutoTopicCreation` se mantiene en `false`; los tópicos se aprovisionan explícitamente por infraestructura (script init en Docker Compose local y definición Terraform para AWS MSK en producción).

### Uso de herramientas de IA
Durante el desarrollo se utilizó un asistente de IA generativa como apoyo de *pair programming* para acelerar la estructuración de código boilerplate, redacción de pruebas unitarias, validadores estáticos (TSDoc/Biome) y documentación técnica. Toda la arquitectura, decisiones de seguridad PCI-DSS, diseño de idempotencia, concurrencia, revisión de código y pruebas en local fueron supervisadas, auditadas y validadas directamente por el autor del repositorio.
