---
trigger: always_on
---

# Convención obligatoria de constantes externalizadas (`*.constants.ts`)

Al crear o modificar cualquier archivo de código en `/src` o `/test`:

1. **Prohibido declarar constantes inline** de configuración, defaults, claves de entorno, mensajes o literales mágicos dentro de archivos de lógica.
2. **Archivo dedicado obligatorio**: agrupa todas las constantes en un archivo hermano `<nombre>.constants.ts` usando objetos inmutables (`as const`).
3. **Importación exclusiva**: el archivo de lógica solo importa los objetos desde `./<nombre>.constants`.
4. **Aislamiento hexagonal**: las constantes de `domain/` viven dentro de `domain/` y nunca importan desde `infrastructure/`.
5. **Seguridad PCI-DSS**: jamás incluyas secretos, tokens, llaves reales ni datos sensibles de tarjeta en archivos de constantes; declara únicamente nombres de claves de entorno o configuraciones no sensibles.
