---
trigger: always_on
---

# Regla obligatoria de mantenimiento de `/README.md`

Cada vez que se agregue o modifique un endpoint, flujo de negocio, variable de entorno, servicio de infraestructura, script o escenario de pruebas en el repositorio:

1. **Mantener `/README.md` sincronizado**: actualiza las secciones correspondientes para que el documento refleje siempre el estado real del proyecto (sin instrucciones obsoletas).
2. **Cero información sensible (Seguridad y PCI-DSS)**: jamás expongas contraseñas reales, llaves privadas, tokens reales, credenciales de nube ni datos reales de tarjeta. Usa exclusivamente placeholders o valores *dummy* explícitos (por ejemplo: `<DUMMY_DB_PASSWORD>`, `dummy_local_key`, `tok_visa_sandbox_4242`).
3. **Ejemplos ejecutables y completos**: incluye siempre comandos verificables (como `curl` o scripts `pnpm`), explicando **para qué sirve** cada ejemplo y **qué respuesta exacta se espera** (código HTTP, cabeceras relevantes y cuerpo JSON).
4. **Diagramas, tablas y recursos visuales**: agrega o actualiza diagramas Mermaid (`flowchart`, `sequenceDiagram`, etc.) y tablas comparativas cuando faciliten entender la arquitectura, los estados o el flujo entre servicios.
5. **Formato impecable**: respeta una jerarquía clara de encabezados Markdown, declara el lenguaje en todos los bloques de código (`bash`, `json`, `dotenv`, `mermaid`, `ts`) y cuida ortografía y consistencia técnica en español.
