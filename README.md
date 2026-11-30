# Monetix Payments Core

Core de procesamiento de pagos idempotente diseñado con **Arquitectura Hexagonal (Ports & Adapters)**, separación **CQRS** (Commands vs Queries), manejo estricto de montos en **centavos enteros (`bigint`)** y controles de seguridad alineados a **PCI-DSS v4.0.1** y **OWASP API Top 10**.

---

## 1. Stack Tecnológico

- **Backend**: NestJS 11, TypeScript, Node.js (v20+ / v24), `class-validator`, `helmet`, `@nestjs/throttler`.
- **Persistencia**: PostgreSQL 16 + **TypeORM** (`synchronize: false`, migraciones versionadas reversibles).
- **Idempotencia y Colas**: Redis 7 (`ioredis` para caché + lock distribuido `SET NX PX`) y **BullMQ** (reversos asíncronos deduplicados por `jobId` con backoff exponencial).
- **Mensajería**: Apache Kafka (`kafkajs`, productor idempotente, `allowAutoTopicCreation: false`, particionado por `merchantId`, aprovisionamiento explícito vía Docker init en local y Terraform para AWS MSK en producción).
- **Gestión de Secretos**: AWS Secrets Manager (`@aws-sdk/client-secrets-manager`, emulado en local con LocalStack en región `mx-central-1`).
- **Observabilidad, Documentación y Calidad**: `/health`, `/metrics` (Prometheus con `prom-client`), **OpenAPI + Redoc** (`/docs` y `/openapi.json`), Biome, validador AST de TSDoc (`scripts/check-tsdoc.ts`), Husky (`pre-commit`, `commit-msg`, `pre-push`), Semgrep PCI-DSS y Jest.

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
└── settlement/                  # Consumidor idempotente de payment.status-changed, ledger y saldos CQRS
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
- **Cero punto flotante para dinero**: todos los montos se reciben como enteros en centavos (`25000` = \$250.00 MXN) y se manejan en dominio y PostgreSQL como `bigint` / `BIGINT`. Además, `StrictIntegerAmountPipe` inspecciona el JSON crudo (`rawBody: true`) y rechaza con `400 Bad Request` valores como `250.00` o `2.5e2` antes de que `JSON.parse` los convierta silenciosamente a entero.
- **Trazabilidad obligatoria (`x-trace-id`)**: `TraceModule` (`TraceMiddleware` → `@TraceId()` → `TraceInterceptor` → `TraceExceptionFilter`) genera o propaga `x-trace-id` en cada petición HTTP, log estructurado, respuesta de error sanitizada y headers de eventos Kafka (`payment.status-changed`).
- **Autenticación por comercio (JWT HS256)**: `MerchantJwtGuard` es un *guard* global que exige `Authorization: Bearer <jwt>` en todos los endpoints `/v1/*` (`/health` y `/metrics` quedan públicos con `@Public()`). El `sub` del token es el UUID del comercio: si el `merchantId` del body (o de la ruta de saldo) no coincide responde `403`, y un `GET /v1/payments/:id` de otro comercio responde `404`. La firma se valida en tiempo constante, solo se acepta `alg: HS256` y el token debe traer `exp`. `JWT_SECRET` (mínimo 32 caracteres) es obligatorio al arrancar (fail-fast).
- **Logs sanitizados**: `sanitizeForLogs` y `sanitizeTextForLogs` redactan claves sensibles y cualquier secuencia de 13–19 dígitos antes de emitir logs o respuestas en `TraceExceptionFilter`. Los errores `500` siempre devuelven `"Internal server error"` sin filtrar detalles internos.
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
KAFKA_SETTLEMENT_GROUP_ID="monetix-settlement-consumer"
KAFKA_ALLOW_AUTO_TOPIC_CREATION="false"

# BullMQ (cola de reversos)
REVERSAL_QUEUE_NAME="monetix-payment-reversals"

# LocalStack Secrets Manager (valores dummy exclusivos para entorno local)
AWS_REGION="mx-central-1"
AWS_ENDPOINT_URL="http://127.0.0.1:4566"
AWS_ACCESS_KEY_ID="dummy_local_key"
AWS_SECRET_ACCESS_KEY="dummy_local_secret"
ACQUIRER_SECRET_NAME="monetix/local/payments/acquirer"

# Autenticación de comercios (JWT HS256, mínimo 32 caracteres)
JWT_SECRET="<DUMMY_LOCAL_JWT_SECRET_DE_32_O_MAS_CARACTERES>"
```

### Paso 2 — Instalar dependencias, levantar infraestructura, migraciones y seed demo

```bash
pnpm install
docker compose up -d
pnpm run migration:run
pnpm run migration:show
pnpm run seed:merchant
```

> **Tópicos Kafka sin auto-creación:** al ejecutar `docker compose up -d`, el servicio `monetix-kafka-init` corre `/scripts/kafka/init-topics.sh` para crear `payment.status-changed` y `payment.status-changed.dlq` (3 particiones c/u). Para entornos AWS MSK (staging/producción), el equivalente declarativo en IaC vive en `/infra/terraform/kafka/`.

### Paso 3 — Levantar el servidor en desarrollo

```bash
pnpm run start:dev
```

### Paso 4 — Generar un token JWT de prueba

Los endpoints `/v1/*` piden `Authorization: Bearer <token>`. En local se genera con el mismo `JWT_SECRET` del `.env`:

```bash
# Token del comercio demo (vigencia 1 hora por defecto)
export TOKEN=$(pnpm --silent token:dev)

# Token de otro comercio y vigencia en segundos: pnpm --silent token:dev <merchantId> <ttl>
export TOKEN_404=$(pnpm --silent token:dev 99999999-9999-4999-8999-999999999999)
```

En `/docs` (Redoc) cada prueba en vivo tiene un campo `Authorization` donde se pega `Bearer <token>`.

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
- `pnpm run test:unit` — ejecuta las 24 pruebas unitarias (`/test/payments.unit.spec.ts` y `/test/settlement.unit.spec.ts`).
- `pnpm run test:e2e` — ejecuta las 8 pruebas E2E con Supertest (`/test/payments.e2e-spec.ts`) contra PostgreSQL, Redis, BullMQ y Kafka reales.
- `pnpm run audit:all` — ejecuta `pnpm audit --audit-level=low` (0 vulnerabilidades permitidas).

---

### 5.2 Pruebas manuales locales con `curl`

Con el servidor levantado (`pnpm run start:dev`) y `$TOKEN` generado (Paso 4), puedes validar cada regla de negocio y seguridad directamente. Sin el header `Authorization` cualquier endpoint `/v1/*` responde `401 Unauthorized`.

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
  -H "Authorization: Bearer $TOKEN" \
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
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: test-bad-001" \
  -d '{"merchantId":"22222222-2222-4222-8222-222222222222","amount":250.50,"currency":"MXN","reference":"ORD-001","cardToken":"tok_visa_sandbox_4242"}'
```
- **Respuesta esperada**: `HTTP/1.1 400 Bad Request` con `"amount must be an integer number"` en `message`.

#### 5. Rechazo `404` cuando el comercio no existe o está inactivo
- **Para qué sirve**: validar integridad referencial contra PostgreSQL y mensaje neutro anti-enumeración (OWASP API1) usando un `merchantId` inexistente.
```bash
curl -i -X POST http://127.0.0.1:3000/v1/payments \
  -H "Authorization: Bearer $TOKEN_404" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: test-404-001" \
  -d '{"merchantId":"99999999-9999-4999-8999-999999999999","amount":25000,"currency":"MXN","reference":"ORD-001","cardToken":"tok_visa_sandbox_4242"}'
```
- **Respuesta esperada**: `HTTP/1.1 404 Not Found`:
```json
{"statusCode":404,"error":"Not Found","message":"Merchant does not exist or is inactive.","path":"/v1/payments","timestamp":"..."}
```

#### 6. Cobro aprobado (`201`), Replay idempotente (`200`), Conflicto (`422`) y Timeout/Reverso (`PENDING_REVERSAL` → `REVERSED`)
- **Pre-requisito**: haber ejecutado `pnpm run seed:merchant` (crea el comercio demo `22222222-2222-4222-8222-222222222222` y su cuenta `MAIN_MXN`).

1. **Cobro aprobado (`201 Created`)**:
```bash
curl -i -X POST http://127.0.0.1:3000/v1/payments \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: idem-demo-001" \
  -d '{"merchantId":"22222222-2222-4222-8222-222222222222","amount":25000,"currency":"MXN","reference":"ORD-DEMO-001","cardToken":"tok_visa_sandbox_4242"}'
```
- **Respuesta esperada**: `HTTP/1.1 201 Created` con `"status":"APPROVED"`, `"amount":25000` y publicación del evento `payment.status-changed` en Kafka.

2. **Replay idempotente (`200 OK` sin doble cobro)**:
```bash
curl -i -X POST http://127.0.0.1:3000/v1/payments \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: idem-demo-001" \
  -d '{"merchantId":"22222222-2222-4222-8222-222222222222","amount":25000,"currency":"MXN","reference":"ORD-DEMO-001","cardToken":"tok_visa_sandbox_4242"}'
```
- **Respuesta esperada**: `HTTP/1.1 200 OK`, cabecera `X-Idempotency-Replayed: true` y exactamente el mismo `id` y `acquirerTxId` del cobro original.

3. **Conflicto de payload (`422 Unprocessable Entity`)**:
```bash
curl -i -X POST http://127.0.0.1:3000/v1/payments \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: idem-demo-001" \
  -d '{"merchantId":"22222222-2222-4222-8222-222222222222","amount":99900,"currency":"MXN","reference":"ORD-DEMO-001","cardToken":"tok_visa_sandbox_4242"}'
```
- **Respuesta esperada**: `HTTP/1.1 422 Unprocessable Entity` (`"Idempotency-Key was already used with a different request payload."`).

4. **Timeout > 5s y reverso asíncrono vía BullMQ (`PENDING_REVERSAL` → `REVERSED`)**:
```bash
curl -i -X POST http://127.0.0.1:3000/v1/payments \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: idem-timeout-001" \
  -d '{"merchantId":"22222222-2222-4222-8222-222222222222","amount":15000,"currency":"MXN","reference":"ORD-TIMEOUT-001","cardToken":"tok_timeout_sandbox_4242"}'
```
- **Respuesta esperada**: tras ~5 segundos responde `HTTP/1.1 201 Created` con `"status":"PENDING_REVERSAL"`. Al consultar `GET /v1/payments/<PAYMENT_ID>` ~2 segundos después, responde `HTTP/1.1 200 OK` con `"status":"REVERSED"`.

5. **Consulta CQRS de saldo acreditado del comercio (`GET /v1/merchants/:merchantId/balance`)**:
- **Para qué sirve**: verificar que el consumidor Kafka de `settlement` procesó `payment.status-changed` (`APPROVED`), registró el asiento `CREDIT` en `ledger_entries` y acreditó `availableCents` en PostgreSQL sin duplicados.
```bash
curl -i -H "Authorization: Bearer $TOKEN" http://127.0.0.1:3000/v1/merchants/22222222-2222-4222-8222-222222222222/balance
```
- **Respuesta esperada**: `HTTP/1.1 200 OK`, cabecera `x-trace-id` y cuerpo JSON con el saldo en centavos enteros:
```json
{"merchantId":"22222222-2222-4222-8222-222222222222","accounts":[{"accountId":"33333333-3333-4333-8333-333333333333","code":"MAIN_MXN","name":"Cuenta Principal MXN","currency":"MXN","availableCents":"25000","pendingCents":"0","updatedAt":"..."}]}
```

---

### 5.3 Suite automatizada Unitaria + E2E (`Supertest + Jest`)

Todos los escenarios críticos de resiliencia y seguridad están cubiertos automáticamente:
- **Unitarias (`pnpm run test:unit` — 24 tests en < 2s):** validan en memoria el dominio puro y los casos de uso de `payments` y `settlement`, el sanitizador PCI-DSS, TypeORM config y observabilidad.
- **E2E (`pnpm run test:e2e` — 8 tests con `supertest`):** levantan `AppModule` real con `{ rawBody: true }`, `ValidationPipe`, `StrictIntegerAmountPipe`, `helmet`, `TraceModule`, `TraceExceptionFilter`, PostgreSQL, Redis, BullMQ y Kafka, verificando automáticamente `GET /health` + `x-trace-id`, `400` sin `Idempotency-Key`, `400` con `"amount": 250.00`, `400` anti-PAN/`forbidNonWhitelisted`, `404`, `201` + `redis.flushall()` → `200` replay + `422`, timeout `>5s` → `PENDING_REVERSAL` → `REVERSED`, y `GET /v1/merchants/:merchantId/balance`.

---

## 6. Contenedorización (Docker) y CI/CD

- **Imagen de producción (`/Dockerfile`)**: build *multi-stage* en `node:24-alpine` con `pnpm prune --prod`, usuario sin privilegios (`USER node`), `HEALTHCHECK` hacia `/health` y exclusión estricta de `.env`/artefactos vía `/.dockerignore`.
```bash
docker build -t monetix-payments-core:local .
```
- **CI DevSecOps (`/.github/workflows/ci.yml`)**: ejecuta Gitleaks, Semgrep PCI-DSS (`/security/pci-dss-rules.yml`), Trivy, `pnpm audit`, Biome, `check:tsdoc`, `build` y `test:unit`.
- **CD (`/.github/workflows/deploy.yml`)**: despliega automáticamente la rama `Release` en VPS vía SSH + `docker compose up -d --build`.

---

## 7. Supuestos Técnicos y Uso de Herramientas de IA

### Supuestos tomados
1. **Unidad monetaria**: el campo `amount` de `POST /v1/payments` se recibe como entero en centavos (ej. `25000` = \$250.00 MXN) y se persiste como `BIGINT` para eliminar errores de redondeo de punto flotante.
2. **Idempotencia en dos niveles**: Redis acelera los replays y provee lock distribuido (`SET NX PX`), mientras PostgreSQL (`UNIQUE(merchant_id, idempotency_key)` + `request_hash` SHA-256 + `response_payload` JSONB) actúa como fuente de verdad duradera si Redis falla o se reinicia.
3. **Reversos asíncronos**: en lugar de `setTimeout` en memoria (que se perdería si el contenedor reinicia), los reversos por timeout se agendan en **BullMQ** usando `jobId = paymentId` (deduplicación entre réplicas) y reintentos con backoff exponencial.
4. **Autenticación**: se usa un JWT HS256 con secreto compartido porque el servicio es interno y no hay un proveedor de identidad en el alcance de la prueba. En producción el `JWT_SECRET` viviría en el gestor de secretos (o se migraría a RS256 con llaves públicas de un IdP) y los tokens los emitiría un servicio de autenticación, no este core. La verificación se implementó con `node:crypto` (HMAC-SHA256 + `timingSafeEqual`) para no agregar dependencias; cambiarla por `@nestjs/jwt` sería directo.
5. **Tópicos Kafka**: `allowAutoTopicCreation` se mantiene en `false`; los tópicos se aprovisionan explícitamente por infraestructura (script init en Docker Compose local y definición Terraform para AWS MSK en producción).

### Uso de herramientas de IA
Durante el desarrollo se utilizó un asistente de IA generativa como apoyo de *pair programming* para acelerar la estructuración de código boilerplate, redacción de pruebas unitarias, validadores estáticos (TSDoc/Biome) y documentación técnica. Toda la arquitectura, decisiones de seguridad PCI-DSS, diseño de idempotencia, concurrencia, revisión de código y pruebas en local fueron supervisadas, auditadas y validadas.

---

## 8. Parte C — Preguntas Escritas

### 1. El comercio reintenta un cobro y Redis se reinició entre ambos intentos. ¿Cómo garantizas que no haya doble cargo?
Como redis unicamente sirve para responder rapido, lo real siempre estára en bdd, entonces si no existe en redis se va a buscarlo en bdd, y al tener el mismo idepotency key y la bdd solo permite un unico registro por (comercio + idepotency key) se regresa el estado en el que se encuentra la transaccion (en caso de ser el mismo payload, si es diferente payload con mismo key se regresa el 422) no se genera una nueva y se actualiza en redis.

### 2. ¿Qué datos de tarjeta se pueden almacenar y bajo qué condiciones? ¿Por qué el CVV no se puede guardar, ni siquiera cifrado?
Despues de la retroalimentacion en vivo en la ultima videollamada me puse a investigar sobre PCI-DSS y ver que es el estándar internacional de seguridad creado, los datos sencibles como el CVV PIN y banda es PROHIBIDO guardarlos en bdd, ya que por normativa podria costarle multas a la empresa y sansiones legales de $37.5 millones de pesos aprox, ademas los numero de tarjetas se guardan unicamente CORTADO en texto plano o encriptado completo.

### 3. Describe cómo desplegarías este servicio en AWS (EKS) y dónde guardarías secretos y llaves.
Las aplicaciones van dockerizadas utilizando EKS, los secretos se guardan en AWS Secrets Manager incluso podria utilizarse ParameterStore guardando unicamente textos no sencibles en parameters, y son accesibles a estos unicamente con persmios de roles, las aplicaciones y bdd no pueden ser publicas, unicamente accecibles por una vpn, a diferencia de los servicios que consumen los clientes esos deben ser expuestos por https y deberan tener un balanceador de carga. y los roles de IAM unicmente pueden ser de lectura.