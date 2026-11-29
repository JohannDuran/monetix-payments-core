# Reglas permanentes del proyecto — monetix-payments-core

Antes de responder, planificar o escribir código en este repositorio, aplica siempre todo lo ya configurado en el workspace sin esperar a que el usuario te lo recuerde:

1. **Artefactos obligatorios del workspace (Skills, MCP, Agentes y PCI DSS)**:
   - Consulta y aplica las skills disponibles en `/.agent/skills/` y `/.agents/skills/` (incluyendo `prisma-cli`, `prisma-client-api`, `prisma-driver-adapter-implementation`, `prisma-postgres`, `prisma-orm-setup` y cualquier `SKILL.md` local).
   - Utiliza los servidores MCP configurados en `/.mcp.json` cuando necesites validar esquema, documentación oficial o estado de herramientas.
   - Antes de crear o modificar flujos de pago, webhooks, DTOs, modelos o logs, audita los cambios contra `/security/pci-dss-rules.yml` y las directrices de `pci-guardian.agent.md` (prohibido persistir o loguear PAN completo, CVV/CVC o track data).

2. **Fuente de verdad y convenciones de arquitectura**:
   - Inspecciona `/package.json`, `/tsconfig.json`, `/src/infrastructure/database/data-source.ts`, `/src/infrastructure/database/entities/` y la estructura actual de `/src` y `/test` antes de asumir rutas o dependencias (ORM oficial del proyecto: **TypeORM** con PostgreSQL).
   - Expresa TODAS las rutas de archivos empezando desde la raíz con `/` inicial (por ejemplo: `/src/infrastructure/database/database.module.ts`).
   - Maneja todos los montos monetarios exclusivamente como enteros (`Int`) o `BigInt` en centavos (`amountCents`, `availableCents`), nunca flotantes ni `Decimal` de JS.
   - **Constantes externalizadas en archivos `*.constants.ts`**: sin importar qué archivo se cree o modifique, nunca declares constantes de configuración, valores por defecto, claves de entorno, mensajes o literales mágicos dentro del archivo de lógica. Crea siempre un archivo de constantes dedicado (`<nombre>.constants.ts`) con objetos inmutables (`as const`) que agrupen sus variables y valores, e impórtalos en el archivo correspondiente (manteniendo la separación hexagonal para que `domain/` nunca importe de `infrastructure/`).
   - Respeta las reglas de `/biome.json`, `/commitlint.config.ts` y `/.husky/pre-push`.
   - **Documentación TSDoc obligatoria**: toda función o método nuevo o modificado en `/src` debe incluir un bloque TSDoc (`/** descripción, @param, @returns */`) validado por `pnpm run check:tsdoc` antes de cada push.

3. **Formato de entrega**:
   - Responde siempre en español técnico claro.
   - Entrega el contenido completo de cada archivo nuevo o modificado junto con su ruta exacta desde `/` y comandos verificables.