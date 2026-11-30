export const OPENAPI_ROUTES = {
  DOCS: '/docs',
  SPEC_JSON: '/openapi.json',
} as const;

export const OPENAPI_TAGS = {
  PAYMENTS: {
    NAME: 'Payments',
    DESCRIPTION:
      'Procesamiento idempotente de cobros en centavos enteros (BigInt), control de timeout 5s y reversos asíncronos vía BullMQ.',
  },
  SETTLEMENT: {
    NAME: 'Settlement',
    DESCRIPTION:
      'Consulta CQRS de saldos acreditados mediante el consumidor Kafka idempotente y transacciones ACID en PostgreSQL.',
  },
  OBSERVABILITY: {
    NAME: 'Observability',
    DESCRIPTION: 'Endpoints de salud de infraestructura y métricas operativas.',
  },
} as const;

export const OPENAPI_METADATA = {
  TITLE: 'Monetix Payments Core API',
  VERSION: '1.0.0',
  DESCRIPTION: [
    'API core de procesamiento de pagos idempotente construida con **Arquitectura Hexagonal**, **CQRS**, **TypeORM + PostgreSQL**, **Redis/BullMQ** y **Apache Kafka**.',
    '',
    '### Reglas del contrato',
    '- **Dinero en centavos enteros (`BigInt`):** nunca envíes decimales (`25000` = `$250.00 MXN`). Cualquier punto decimal (incluyendo `250.00`) o notación científica es rechazado con `400 Bad Request`.',
    '- **Idempotencia obligatoria (`Idempotency-Key`):** repetir la misma llave con el mismo payload responde `200 OK` + `X-Idempotency-Replayed: true` sin volver a cobrar (incluso si Redis se reinicia). Reutilizar la misma llave con payload distinto responde `422 Unprocessable Entity`.',
    '- **Trazabilidad (`x-trace-id`):** puedes enviar `x-trace-id` en cada petición; si no se envía, el servicio genera un UUIDv4 y lo propaga en logs, errores y headers de Kafka.',
    '- **PCI-DSS v4.0.1:** únicamente se aceptan tokens opacos `cardToken` con prefijo `tok_`. Cualquier campo no declarado o secuencia similar a número de tarjeta es rechazado con `400 Bad Request`.',
    '',
    '- **Autenticación (`Authorization: Bearer <JWT>`):** todos los endpoints `/v1/*` exigen un JWT HS256 cuyo `sub` es el UUID del comercio. Genera uno local con `pnpm run token:dev`. Sin token o con token inválido responde `401`; si el token es de otro comercio, `403`.',
    '',
    '### Tokens Sandbox para pruebas en vivo',
    '| `cardToken` | Comportamiento simulado | Estado final |',
    '| :--- | :--- | :--- |',
    '| `tok_visa_sandbox_4242` | Aprobación inmediata + evento Kafka + acreditación de saldo | `APPROVED` |',
    '| `tok_decline_sandbox_4242` | Rechazo del adquirente (`DO_NOT_HONOR`) | `DECLINED` |',
    '| `tok_timeout_sandbox_4242` | Latencia > 5s → `PENDING_REVERSAL` → reverso asíncrono BullMQ | `REVERSED` |',
  ].join('\n'),
} as const;

export const REDOC_UI_CONFIG = {
  PAGE_TITLE: 'Monetix Payments Core — API Reference',
  BUNDLE_URL: 'https://cdn.jsdelivr.net/npm/redoc@2.2.0/bundles/redoc.standalone.js',
  FONTS_URL:
    'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap',
  CONTENT_TYPE_HTML: 'text/html; charset=utf-8',
  CONTENT_TYPE_JSON: 'application/json; charset=utf-8',
  CSP_HEADER: 'Content-Security-Policy',
  CORP_HEADER: 'Cross-Origin-Resource-Policy',
  CORP_CROSS_ORIGIN: 'cross-origin',
  CSP_POLICY:
    "default-src 'self' https://cdn.jsdelivr.net; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https:; connect-src 'self' https://cdn.jsdelivr.net;",
  OPTIONS: {
    hideDownloadButton: false,
    expandResponses: '200,201',
    pathInMiddlePanel: true,
    requiredPropsFirst: true,
    sortPropsAlphabetically: false,
    theme: {
      spacing: {
        unit: 5,
        sectionHorizontal: 40,
        sectionVertical: 32,
      },
      colors: {
        primary: {
          main: '#0F766E',
        },
        success: {
          main: '#059669',
        },
        warning: {
          main: '#D97706',
        },
        error: {
          main: '#DC2626',
        },
        text: {
          primary: '#0F172A',
          secondary: '#475569',
        },
        http: {
          get: '#0284C7',
          post: '#059669',
          put: '#D97706',
          delete: '#DC2626',
        },
      },
      typography: {
        fontSize: '15px',
        lineHeight: '1.6',
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
        headings: {
          fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
          fontWeight: '700',
        },
        code: {
          fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
          fontSize: '13px',
          color: '#E2E8F0',
          backgroundColor: '#1E293B',
        },
      },
      sidebar: {
        width: '280px',
        backgroundColor: '#0B1221',
        textColor: '#E2E8F0',
        activeTextColor: '#2DD4BF',
        groupItems: {
          textTransform: 'uppercase',
        },
      },
      rightPanel: {
        backgroundColor: '#0F172A',
        textColor: '#F8FAFC',
        width: '42%',
      },
    },
  },
} as const;

export interface RedocEditableField {
  readonly key: string;
  readonly label: string;
  readonly location: 'header' | 'path' | 'body';
  readonly defaultValue: string;
  readonly isRawJsonNumber?: boolean;
}

export interface RedocSandboxScenario {
  readonly id: string;
  readonly operationId: string;
  readonly expectedStatus: string;
  readonly badgeType: 'success' | 'info' | 'warn' | 'error';
  readonly title: string;
  readonly description: string;
  readonly method: 'GET' | 'POST';
  readonly pathTemplate: string;
  readonly fields: readonly RedocEditableField[];
}

/** Campo `Authorization` que se antepone a cada escenario `/v1/*` del sandbox de Redoc. */
export const REDOC_AUTH_FIELD: RedocEditableField = {
  key: 'Authorization',
  label: 'Authorization (pnpm run token:dev)',
  location: 'header',
  defaultValue: 'Bearer <pega-aqui-tu-token>',
};

export const REDOC_PROTECTED_PATH_PREFIX = '/v1/';

export const REDOC_SANDBOX_SCENARIOS: readonly RedocSandboxScenario[] = [
  {
    id: 'payment-approved-201',
    operationId: 'PaymentsController_createPayment',
    expectedStatus: '201 Created',
    badgeType: 'success',
    title: 'Cobro aprobado (APPROVED + Kafka)',
    description: 'Edita cualquier campo válido y pulsa ▶ Test para cobrar en vivo.',
    method: 'POST',
    pathTemplate: '/v1/payments',
    fields: [
      {
        key: 'Idempotency-Key',
        label: 'Idempotency-Key',
        location: 'header',
        defaultValue: 'idem-docs-201',
      },
      {
        key: 'x-trace-id',
        label: 'x-trace-id',
        location: 'header',
        defaultValue: 'trace-docs-201',
      },
      {
        key: 'merchantId',
        label: 'merchantId',
        location: 'body',
        defaultValue: '22222222-2222-4222-8222-222222222222',
      },
      {
        key: 'amount',
        label: 'amount (centavos)',
        location: 'body',
        defaultValue: '25000',
        isRawJsonNumber: true,
      },
      { key: 'currency', label: 'currency', location: 'body', defaultValue: 'MXN' },
      { key: 'reference', label: 'reference', location: 'body', defaultValue: 'ORD-DOCS-001' },
      {
        key: 'cardToken',
        label: 'cardToken',
        location: 'body',
        defaultValue: 'tok_visa_sandbox_4242',
      },
    ],
  },
  {
    id: 'payment-replay-200',
    operationId: 'PaymentsController_createPayment',
    expectedStatus: '200 Replay',
    badgeType: 'info',
    title: 'Replay idempotente (sin doble cobro)',
    description:
      'Repite la misma Idempotency-Key + payload y verifica X-Idempotency-Replayed: true.',
    method: 'POST',
    pathTemplate: '/v1/payments',
    fields: [
      {
        key: 'Idempotency-Key',
        label: 'Idempotency-Key',
        location: 'header',
        defaultValue: 'idem-docs-201',
      },
      {
        key: 'x-trace-id',
        label: 'x-trace-id',
        location: 'header',
        defaultValue: 'trace-docs-replay',
      },
      {
        key: 'merchantId',
        label: 'merchantId',
        location: 'body',
        defaultValue: '22222222-2222-4222-8222-222222222222',
      },
      {
        key: 'amount',
        label: 'amount (centavos)',
        location: 'body',
        defaultValue: '25000',
        isRawJsonNumber: true,
      },
      { key: 'currency', label: 'currency', location: 'body', defaultValue: 'MXN' },
      { key: 'reference', label: 'reference', location: 'body', defaultValue: 'ORD-DOCS-001' },
      {
        key: 'cardToken',
        label: 'cardToken',
        location: 'body',
        defaultValue: 'tok_visa_sandbox_4242',
      },
    ],
  },
  {
    id: 'payment-conflict-422',
    operationId: 'PaymentsController_createPayment',
    expectedStatus: '422 Conflict',
    badgeType: 'warn',
    title: 'Conflicto de payload (misma llave, monto distinto)',
    description: 'Reutiliza la misma Idempotency-Key alterando amount a 99900.',
    method: 'POST',
    pathTemplate: '/v1/payments',
    fields: [
      {
        key: 'Idempotency-Key',
        label: 'Idempotency-Key',
        location: 'header',
        defaultValue: 'idem-docs-201',
      },
      {
        key: 'x-trace-id',
        label: 'x-trace-id',
        location: 'header',
        defaultValue: 'trace-docs-422',
      },
      {
        key: 'merchantId',
        label: 'merchantId',
        location: 'body',
        defaultValue: '22222222-2222-4222-8222-222222222222',
      },
      {
        key: 'amount',
        label: 'amount (centavos)',
        location: 'body',
        defaultValue: '99900',
        isRawJsonNumber: true,
      },
      { key: 'currency', label: 'currency', location: 'body', defaultValue: 'MXN' },
      { key: 'reference', label: 'reference', location: 'body', defaultValue: 'ORD-DOCS-001' },
      {
        key: 'cardToken',
        label: 'cardToken',
        location: 'body',
        defaultValue: 'tok_visa_sandbox_4242',
      },
    ],
  },
  {
    id: 'payment-decimal-400',
    operationId: 'PaymentsController_createPayment',
    expectedStatus: '400 Decimal',
    badgeType: 'error',
    title: 'Monto decimal rechazado (250.00)',
    description: 'Valida que StrictIntegerAmountPipe bloquee punto decimal en JSON crudo.',
    method: 'POST',
    pathTemplate: '/v1/payments',
    fields: [
      {
        key: 'Idempotency-Key',
        label: 'Idempotency-Key',
        location: 'header',
        defaultValue: 'idem-docs-dec',
      },
      {
        key: 'x-trace-id',
        label: 'x-trace-id',
        location: 'header',
        defaultValue: 'trace-docs-dec',
      },
      {
        key: 'merchantId',
        label: 'merchantId',
        location: 'body',
        defaultValue: '22222222-2222-4222-8222-222222222222',
      },
      {
        key: 'amount',
        label: 'amount (crudo)',
        location: 'body',
        defaultValue: '250.00',
        isRawJsonNumber: true,
      },
      { key: 'currency', label: 'currency', location: 'body', defaultValue: 'MXN' },
      { key: 'reference', label: 'reference', location: 'body', defaultValue: 'ORD-DOCS-DEC' },
      {
        key: 'cardToken',
        label: 'cardToken',
        location: 'body',
        defaultValue: 'tok_visa_sandbox_4242',
      },
    ],
  },
  {
    id: 'payment-missing-key-400',
    operationId: 'PaymentsController_createPayment',
    expectedStatus: '400 Sin Key',
    badgeType: 'error',
    title: 'Falta header Idempotency-Key',
    description: 'Deja Idempotency-Key vacío para comprobar el rechazo 400.',
    method: 'POST',
    pathTemplate: '/v1/payments',
    fields: [
      {
        key: 'Idempotency-Key',
        label: 'Idempotency-Key (vacío)',
        location: 'header',
        defaultValue: '',
      },
      {
        key: 'x-trace-id',
        label: 'x-trace-id',
        location: 'header',
        defaultValue: 'trace-docs-nokey',
      },
      {
        key: 'merchantId',
        label: 'merchantId',
        location: 'body',
        defaultValue: '22222222-2222-4222-8222-222222222222',
      },
      {
        key: 'amount',
        label: 'amount (centavos)',
        location: 'body',
        defaultValue: '25000',
        isRawJsonNumber: true,
      },
      { key: 'currency', label: 'currency', location: 'body', defaultValue: 'MXN' },
      { key: 'reference', label: 'reference', location: 'body', defaultValue: 'ORD-DOCS-NOKEY' },
      {
        key: 'cardToken',
        label: 'cardToken',
        location: 'body',
        defaultValue: 'tok_visa_sandbox_4242',
      },
    ],
  },
  {
    id: 'payment-pan-400',
    operationId: 'PaymentsController_createPayment',
    expectedStatus: '400 PCI-DSS',
    badgeType: 'error',
    title: 'Bloqueo PCI-DSS (formato PAN)',
    description: 'Valida que CardToken rechace secuencias numéricas de tarjeta (16 dígitos).',
    method: 'POST',
    pathTemplate: '/v1/payments',
    fields: [
      {
        key: 'Idempotency-Key',
        label: 'Idempotency-Key',
        location: 'header',
        defaultValue: 'idem-docs-pan',
      },
      {
        key: 'x-trace-id',
        label: 'x-trace-id',
        location: 'header',
        defaultValue: 'trace-docs-pan',
      },
      {
        key: 'merchantId',
        label: 'merchantId',
        location: 'body',
        defaultValue: '22222222-2222-4222-8222-222222222222',
      },
      {
        key: 'amount',
        label: 'amount (centavos)',
        location: 'body',
        defaultValue: '25000',
        isRawJsonNumber: true,
      },
      { key: 'currency', label: 'currency', location: 'body', defaultValue: 'MXN' },
      { key: 'reference', label: 'reference', location: 'body', defaultValue: 'ORD-DOCS-PAN' },
      { key: 'cardToken', label: 'cardToken', location: 'body', defaultValue: '4111111111111111' },
    ],
  },
  {
    id: 'payment-merchant-404',
    operationId: 'PaymentsController_createPayment',
    expectedStatus: '404 Not Found',
    badgeType: 'error',
    title: 'Comercio inexistente',
    description: 'Valida integridad referencial y respuesta neutra anti-enumeración.',
    method: 'POST',
    pathTemplate: '/v1/payments',
    fields: [
      {
        key: 'Idempotency-Key',
        label: 'Idempotency-Key',
        location: 'header',
        defaultValue: 'idem-docs-404',
      },
      {
        key: 'x-trace-id',
        label: 'x-trace-id',
        location: 'header',
        defaultValue: 'trace-docs-404',
      },
      {
        key: 'merchantId',
        label: 'merchantId',
        location: 'body',
        defaultValue: '99999999-9999-4999-8999-999999999999',
      },
      {
        key: 'amount',
        label: 'amount (centavos)',
        location: 'body',
        defaultValue: '25000',
        isRawJsonNumber: true,
      },
      { key: 'currency', label: 'currency', location: 'body', defaultValue: 'MXN' },
      { key: 'reference', label: 'reference', location: 'body', defaultValue: 'ORD-DOCS-404' },
      {
        key: 'cardToken',
        label: 'cardToken',
        location: 'body',
        defaultValue: 'tok_visa_sandbox_4242',
      },
    ],
  },
  {
    id: 'payment-timeout-reversal',
    operationId: 'PaymentsController_createPayment',
    expectedStatus: '201 → REVERSED',
    badgeType: 'warn',
    title: 'Timeout >5s + Reverso BullMQ',
    description:
      'Tarda ~5s, responde PENDING_REVERSAL y dispara el reverso asíncrono hacia REVERSED.',
    method: 'POST',
    pathTemplate: '/v1/payments',
    fields: [
      {
        key: 'Idempotency-Key',
        label: 'Idempotency-Key',
        location: 'header',
        defaultValue: 'idem-docs-timeout',
      },
      {
        key: 'x-trace-id',
        label: 'x-trace-id',
        location: 'header',
        defaultValue: 'trace-docs-timeout',
      },
      {
        key: 'merchantId',
        label: 'merchantId',
        location: 'body',
        defaultValue: '22222222-2222-4222-8222-222222222222',
      },
      {
        key: 'amount',
        label: 'amount (centavos)',
        location: 'body',
        defaultValue: '15000',
        isRawJsonNumber: true,
      },
      { key: 'currency', label: 'currency', location: 'body', defaultValue: 'MXN' },
      { key: 'reference', label: 'reference', location: 'body', defaultValue: 'ORD-DOCS-TIMEOUT' },
      {
        key: 'cardToken',
        label: 'cardToken',
        location: 'body',
        defaultValue: 'tok_timeout_sandbox_4242',
      },
    ],
  },
  {
    id: 'payment-get-by-id',
    operationId: 'PaymentsController_getPayment',
    expectedStatus: '200 OK',
    badgeType: 'info',
    title: 'Consultar orden de pago por UUID',
    description:
      'Se autorrellena con el último paymentId creado arriba o puedes pegar cualquier UUID.',
    method: 'GET',
    pathTemplate: '/v1/payments/{id}',
    fields: [
      {
        key: 'id',
        label: 'id (payment UUID)',
        location: 'path',
        defaultValue: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      },
      {
        key: 'x-trace-id',
        label: 'x-trace-id',
        location: 'header',
        defaultValue: 'trace-docs-get-payment',
      },
    ],
  },
  {
    id: 'settlement-balance-200',
    operationId: 'SettlementController_getMerchantBalance',
    expectedStatus: '200 OK',
    badgeType: 'success',
    title: 'Saldo acreditado del comercio (CQRS)',
    description: 'Consulta las cuentas y saldos en centavos enteros acreditados vía Kafka.',
    method: 'GET',
    pathTemplate: '/v1/merchants/{merchantId}/balance',
    fields: [
      {
        key: 'merchantId',
        label: 'merchantId (UUID)',
        location: 'path',
        defaultValue: '22222222-2222-4222-8222-222222222222',
      },
      {
        key: 'x-trace-id',
        label: 'x-trace-id',
        location: 'header',
        defaultValue: 'trace-docs-balance',
      },
    ],
  },
  {
    id: 'health-200',
    operationId: 'HealthController_check',
    expectedStatus: '200 OK',
    badgeType: 'success',
    title: 'Healthcheck + PostgreSQL',
    description: 'Verifica disponibilidad de la API, PostgreSQL y propagación de x-trace-id.',
    method: 'GET',
    pathTemplate: '/health',
    fields: [
      {
        key: 'x-trace-id',
        label: 'x-trace-id',
        location: 'header',
        defaultValue: 'trace-docs-health',
      },
    ],
  },
] as const;
