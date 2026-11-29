# Reglas permanentes del proyecto — monetix-payments-core

Antes de responder, planificar o escribir código en este repositorio, aplica siempre todo lo ya configurado en el workspace sin esperar a que el usuario te lo recuerde:

1. **Artefactos obligatorios del workspace (Skills, Rules, MCP, Agentes y PCI DSS)**:
   - Consulta y aplica las reglas en `/.agent/rules/` (`always-use-workspace.md`, `externalized-constants.md`, `nestjs-architecture.md`, `readme-maintenance.md`) y las skills disponibles en `/.github/skills/` (incluyendo `payment-resilience-qa` y `nestjs-architecture`) y cualquier `SKILL.md` local.
   - Utiliza los servidores MCP configurados en `/.mcp.json` cuando necesites validar esquema, documentación oficial o estado de herramientas.
   - Antes de crear o modificar flujos de pago, webhooks, DTOs, modelos o logs, audita los cambios contra `/security/pci-dss-rules.yml` y las directrices de `/.github/agents/pci-guardian.agent.md` (prohibido persistir o loguear PAN completo, CVV/CVC o track data).

2. **Fuente de verdad, arquitectura NestJS y convenciones**:
   - Inspecciona `/package.json`, `/tsconfig.json`, `/src/infrastructure/database/data-source.ts`, `/src/infrastructure/database/entities/` y la estructura actual de `/src` y `/test` antes de asumir rutas o dependencias (ORM oficial del proyecto: **TypeORM** con PostgreSQL).
   - Cumple estrictamente los bloques oficiales de NestJS y su orden de ejecución (*Middleware → Guards → Interceptors → Pipes → Controller → Providers*, apoyados por *Modules*, *Exception filters* y *Custom decorators*): controladores delgados sin lógica de negocio ni `process.env`/TypeORM directo, casos de uso/adaptadores en *Providers* con inyección por constructor y rehidratación de entidades vía `.rehydrate(...)`, manteniendo `domain/` puro y sin importar de `infrastructure/` ni de `@nestjs/*`/`typeorm`.
   - Expresa TODAS las rutas de archivos empezando desde la raíz con `/` inicial (por ejemplo: `/src/infrastructure/database/database.module.ts`).
   - Maneja todos los montos monetarios exclusivamente como enteros (`Int`) o `BigInt` en centavos (`amountCents`, `availableCents`), nunca flotantes ni `Decimal` de JS.
   - **Constantes externalizadas en archivos `*.constants.ts`**: sin importar qué archivo se cree o modifique, nunca declares constantes de configuración, valores por defecto, claves de entorno, mensajes o literales mágicos dentro del archivo de lógica. Crea siempre un archivo de constantes dedicado (`<nombre>.constants.ts`) con objetos inmutables (`as const`) que agrupen sus variables y valores, e impórtalos en el archivo correspondiente.
   - Respeta las reglas de `/biome.json`, `/commitlint.config.ts` y `/.husky/pre-push`.
   - **Documentación TSDoc obligatoria**: toda función o método nuevo o modificado en `/src` debe incluir un bloque TSDoc (`/** descripción, @param, @returns */`) validado por `pnpm run check:tsdoc` antes de cada push.
   - **Trazabilidad obligatoria (`trace-id`)**: toda petición HTTP entrante, log estructurado, error devuelto por `ExceptionFilter`, llamada saliente y evento publicado en Kafka debe propagar y registrar un `trace-id` (`x-trace-id`), respetando el orden de NestJS (*Middleware* para generar/extraer y adjuntar en request/respuesta, *Custom Decorator* `@TraceId()` para leerlo limpio, *Interceptor* y *ExceptionFilter* para incluirlo en logs/respuestas sanitizadas sin exponer datos PCI-DSS) y externalizando cabeceras, defaults y claves en `*.constants.ts`.

3. **Formato de entrega**:
   - Responde siempre en español técnico claro.
   - Entrega el contenido completo de cada archivo nuevo o modificado junto con su ruta exacta desde `/` y comandos verificables.