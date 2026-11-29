---
name: nestjs-architecture
description: Enforce strict NestJS building blocks (Modules, Controllers, Providers, Middleware, Exception filters, Pipes, Guards, Interceptors, Custom decorators) and clean domain boundaries when creating or refactoring code in src/.
---

# NestJS Architecture Skill

Aplica este checklist al crear o modificar módulos, rutas, DTOs, filtros, guards, interceptors, pipes o decoradores en `src/`:

## Checklist por bloque
- **Module**: define límites claros del módulo y exporta únicamente lo que otros módulos necesitan.
- **Controller**: sin lógica de negocio, sin queries directas ni `process.env`; solo orquesta el caso de uso inyectado.
- **Provider**: inyecta dependencias por constructor; separa casos de uso de adaptadores de infraestructura (DB, Kafka, Redis) y usa `.rehydrate(...)` al leer registros persistidos.
- **Pipe**: valida y transforma entradas antes del controller; nunca confiar en payloads sin tipar o `any`.
- **Guard**: decide acceso (`CanActivate`) y lanza `UnauthorizedException` / `ForbiddenException` cuando corresponda.
- **Interceptor**: encapsula comportamiento pre/post-handler (métricas, logging, headers/idempotencia) sin contaminar el controller.
- **Exception Filter**: centraliza manejo de errores y garantiza sanitización de datos sensibles y montos/estados consistentes.
- **Custom Decorator**: encapsula extracción repetitiva de headers/contexto o metadatos de seguridad/observabilidad.
- **Middleware**: reservado para tareas HTTP previas al guard/pipe (p. ej. correlación de request y propagación de `traceId`).
- **Trazabilidad (`traceId`)**: Middleware, Custom Decorator (`@TraceId()`), Interceptor y Exception Filter garantizan que `traceId` viaje desde la entrada HTTP hasta logs, errores y productores (como Kafka, en sus headers) sin filtrar datos sensibles.