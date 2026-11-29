# Gobernanza de Arquitectura Hexagonal, SOLID, NestJS y PCI-DSS v4.0.1 — Monetix

Todo código generado o modificado en este repositorio DEBE cumplir estrictamente estas reglas:

1. **Arquitectura Hexagonal (Ports & Adapters), SOLID y NestJS:**
   - `/src/*/domain/`: TypeScript 100% puro. PROHIBIDO importar `@nestjs/*`, `typeorm`, `@nestjs/typeorm`, `ioredis`, `kafkajs` o `@aws-sdk/*`, o depender de `/src/*/infrastructure/`.
   - `/src/*/application/`: Casos de uso desacoplados dependiendo exclusivamente de interfaces/puertos (`ports/`).
   - `/src/*/infrastructure/`: Adaptadores concretos (HTTP con NestJS, TypeORM con PostgreSQL, Redis, Kafka, AWS Secrets Manager) y reconstrucción de entidades de dominio vía `.rehydrate(...)`.
   - En la capa HTTP y de transporte, respeta los bloques oficiales de NestJS y su orden de ejecución (*Middleware → Guards → Interceptors → Pipes → Controller → Providers*, apoyados por *Modules*, *Exception filters* y *Custom decorators*), manteniendo los *Controllers* delgados y sin lógica de negocio.

2. **Estándar Financiero (Cero Punto Flotante):**
   - PROHIBIDO `float`, `double` o `parseFloat` para dinero. Todo monto se maneja exclusivamente como enteros en centavos (`amountCents`, `availableCents`) con moneda `ISO-4217` (usando `bigint` en TypeScript / `BIGINT` en PostgreSQL cuando aplique según el contrato del módulo).

3. **Cumplimiento Legal PCI-DSS v4.0.1:**
   - PROHIBICIÓN ABSOLUTA de `cvv`, `cvc`, `cvv2`, `pan`, `track1`, `track2` o `pin` (Req 3.2 SAD). Solo `cardToken` opaco (`tok_...`).
   - PROHIBICIÓN de secretos hardcodeados (`sk_live_...`, `AKIA...`). Usar `SecretsService` (AWS Secrets Manager).

4. **Tooling, Constantes y Documentación Obligatoria:**
   - Usar exclusivamente `volta` + `pnpm` + `typeorm` + `biome` + TypeScript (`.ts`). Prohibido `console.log` (usar `Logger` con sanitización PCI-DSS).
   - Externaliza constantes, claves de entorno, defaults y mensajes en archivos `*.constants.ts` con objetos `as const`.
   - Documenta con TSDoc (`/** ... @param ... @returns */`) toda función o método nuevo o modificado en `/src` y usa rutas con `/` inicial al referenciar archivos del repo.
   - Propaga y registra `trace-id` (`x-trace-id`) en flujos HTTP, logs, respuestas de error y eventos/mensajes entre servicios, manteniendo la sanitización PCI-DSS y externalizando nombres de headers y claves en archivos `*.constants.ts`.