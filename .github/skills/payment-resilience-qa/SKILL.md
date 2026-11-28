---
name: payment-resilience-qa
description: Genera pruebas unitarias y E2E con Jest y Supertest para pagos idempotentes, timeouts y Kafka.
---
Al generar pruebas para `payments` o `settlement`:
1. Usa centavos enteros (`amountCents: 25000` = $250.00).
2. Incluye prueba de reinicio de Redis (`redis.flushall()`) verificando HTTP `200` desde PostgreSQL sin doble cobro.
3. Incluye prueba de payload distinto con misma `Idempotency-Key` verificando HTTP `422`.
4. Incluye prueba de rechazo `400` si se envía `cvv` o `pan`.
5. Incluye prueba de latencia `>5000ms` verificando estado `PENDING_REVERSAL`.