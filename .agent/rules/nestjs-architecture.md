---
trigger: always_on
---

# Cumplimiento Estricto de Arquitectura NestJS

Todo código en `src/` que exponga endpoints, maneje peticiones HTTP, valide entradas, aplique seguridad/observabilidad o conecte infraestructura DEBE usar exclusivamente los bloques oficiales de NestJS y respetar su orden de ejecución:

1. **Modules (`@Module`)**: encapsulan features (`imports`, `controllers`, `providers`, `exports`) sin dependencias circulares.
2. **Middleware (`NestMiddleware`)**: extrae o genera `x-trace-id` (UUID si no viene), lo asocia a la petición y lo devuelve en el header `x-trace-id` de la respuesta, además de gestionar correlación o preparación de bajo nivel antes de Guards/Pipes.
3. **Guards (`CanActivate`)**: autenticación y autorización (API keys, firmas HMAC, scopes, pertenencia de comercio).
4. **Interceptors (`NestInterceptor`)**: adjuntan el `traceId` al contexto de logs estructurados y métricas de la petición, y gestionan timeouts, idempotencia o transformación de respuesta sin duplicar lógica de negocio.
5. **Pipes (`PipeTransform`)**: validación y transformación de DTOs (`ValidationPipe` con `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`) y validación de parámetros/tokens (`tok_`, centavos enteros, UUIDs).
6. **Controllers (`@Controller`)**: capa delgada; reciben DTOs validados y datos vía **Custom Decorators**, delegan a un Caso de Uso (`Provider`) y devuelven respuesta. Sin lógica de negocio ni `process.env` directo.
7. **Providers (`@Injectable`)**: casos de uso, repositorios TypeORM, publishers de Kafka, clientes Redis/configuración. Usan `.rehydrate(...)` al reconstruir entidades de dominio desde persistencia y mantienen el núcleo de dominio puro (sin acoplar entidades de dominio a NestJS o TypeORM).
8. **Exception Filters (`ExceptionFilter`)**: traducen errores a respuestas HTTP limpias, incluyen el `traceId` en el payload de error y en el log sanitizado (cumplimiento PCI-DSS) para correlacionar fallos al instante, y ocultan detalles internos o datos sensibles.
9. **Custom Decorators (`createParamDecorator` / `SetMetadata`)**: extraen valores del request como `@TraceId()`, `@CurrentMerchant()` o `@IdempotencyKey()`, o declaran metadatos para Guards/Interceptors.