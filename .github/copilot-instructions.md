# Gobernanza de Arquitectura Hexagonal, SOLID y PCI-DSS v4.0.1 — Monetix

Todo código generado o modificado en este repositorio DEBE cumplir estrictamente estas reglas:
1. **Arquitectura Hexagonal (Ports & Adapters) y SOLID:**
   - `src/*/domain/`: TypeScript 100% puro. PROHIBIDO importar `@nestjs/*`, `typeorm`, `@nestjs/typeorm`, `ioredis`, `kafkajs` o `@aws-sdk/*`.
   - `src/*/application/`: Casos de uso desacoplados dependiendo exclusivamente de interfaces (`ports/`).
   - `src/*/infrastructure/`: Adaptadores concretos (HTTP, TypeORM, Redis, Kafka, AWS Secrets Manager).
2. **Estándar Financiero (Cero Punto Flotante):**
   - PROHIBIDO `float`, `double` o `parseFloat` para dinero. Todo monto usa **centavos enteros (`bigint` en TypeScript / `BIGINT` en TypeORM/PostgreSQL)** + moneda ISO-4127 (`ISO-4217`).
3. **Cumplimiento Legal PCI-DSS v4.0.1:**
   - PROHIBICIÓN ABSOLUTA de `cvv`, `cvc`, `cvv2`, `pan`, `track1`, `track2` o `pin` (Req 3.2 SAD). Solo `cardToken` opaco (`tok_...`).
   - PROHIBICIÓN de secretos hardcodeados (`sk_live_...`, `AKIA...`). Usar `SecretsService` (AWS Secrets Manager).
4. **Tooling Obligatorio:**
   - Usar exclusivamente `volta` + `pnpm` + `typeorm` + `biome` + TypeScript (`.ts`). Prohibido `console.log` (usar `Logger` con sanitización PCI-DSS).