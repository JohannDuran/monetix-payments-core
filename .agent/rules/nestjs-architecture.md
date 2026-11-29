---
trigger: always_on
---

# Cumplimiento Estricto de Arquitectura NestJS

Todo código en `src/` que exponga endpoints, maneje peticiones HTTP, valide entradas, aplique seguridad/observabilidad o conecte infraestructura DEBE usar exclusivamente los bloques oficiales de NestJS y respetar su orden de ejecución:

1. **Modules (`@Module`)**: encapsulan features (`imports`, `controllers`, `providers`, `exports`) sin dependencias circulares.
2. **Middleware (`NestMiddleware`)**: trazabilidad (`correlationId` / headers HTTP) y preparación de request de bajo nivel antes de Guards/Pipes.
3. **Guards (`CanActivate`)**: autenticación y autorización (API keys, firmas HMAC, scopes, pertenencia de comercio).
4. **Interceptors (`NestInterceptor`)**: logs estructurados, métricas, timeouts, idempotencia y transformación de respuesta.
5. **Pipes (`PipeTransform`)**: validación y transformación de DTOs (`ValidationPipe` con `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`) y validación de parámetros/tokens (`tok_`, centavos enteros, UUIDs).
6. **Controllers (`@Controller`)**: capa delgada; reciben DTOs validados y datos vía **Custom Decorators**, delegan a un Caso de Uso (`Provider`) y devuelven respuesta. Sin lógica de negocio ni `process.env` directo.
7. **Providers (`@Injectable`)**: casos de uso, repositorios TypeORM, publishers de Kafka, clientes Redis/configuración. Usan `.rehydrate(...)` al reconstruir entidades de dominio desde persistencia y mantienen el núcleo de dominio puro (sin acoplar entidades de dominio a NestJS o TypeORM).
8. **Exception Filters (`ExceptionFilter`)**: traducen errores a respuestas HTTP limpias y enmascaran datos sensibles (PAN, CVV, secretos, stack traces) bajo criterios PCI-DSS.
9. **Custom Decorators (`createParamDecorator` / `SetMetadata`)**: extraen valores del request (`@CurrentMerchant()`, `@IdempotencyKey()`, etc.) o metadatos para Guards/Interceptors.