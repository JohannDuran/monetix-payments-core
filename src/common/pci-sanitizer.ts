import {
  PCI_SANITIZER_LIMITS,
  PCI_SANITIZER_PATTERNS,
  PCI_SANITIZER_REPLACEMENTS,
} from './pci-sanitizer.constants';

/**
 * Enmascara posibles secuencias numéricas con longitud de PAN (13 a 19 dígitos) dentro de un texto.
 *
 * @param input - Cadena de texto potencialmente expuesta en logs o respuestas.
 * @returns Cadena con cualquier candidato a PAN reemplazado por un marcador seguro.
 */
function redactPanCandidates(input: string): string {
  return input.replace(PCI_SANITIZER_PATTERNS.PAN_CANDIDATE, (match: string) => {
    const digitsOnly = match.replace(PCI_SANITIZER_PATTERNS.NON_DIGIT, '');
    if (
      digitsOnly.length >= PCI_SANITIZER_LIMITS.MIN_PAN_DIGITS &&
      digitsOnly.length <= PCI_SANITIZER_LIMITS.MAX_PAN_DIGITS
    ) {
      return PCI_SANITIZER_REPLACEMENTS.REDACTED_PAN;
    }
    return match;
  });
}

/**
 * Recorre recursivamente cualquier estructura para redactar campos sensibles y evitar ciclos.
 *
 * @param value - Valor a sanitizar.
 * @param depth - Profundidad actual de recursión.
 * @param seen - Conjunto de objetos ya visitados para detectar referencias circulares.
 * @returns Representación segura lista para serialización en logs.
 */
function sanitizeInternal(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === 'string') {
    return redactPanCandidates(value);
  }

  if (typeof value === 'bigint') {
    return value.toString();
  }

  if (typeof value !== 'object') {
    return value;
  }

  if (depth >= PCI_SANITIZER_LIMITS.MAX_DEPTH) {
    return PCI_SANITIZER_REPLACEMENTS.REDACTED_VALUE;
  }

  if (seen.has(value)) {
    return PCI_SANITIZER_REPLACEMENTS.CIRCULAR_REF;
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeInternal(item, depth + 1, seen));
  }

  const output: Record<string, unknown> = {};
  for (const [key, entryValue] of Object.entries(value)) {
    if (PCI_SANITIZER_PATTERNS.SENSITIVE_KEY.test(key)) {
      output[key] = PCI_SANITIZER_REPLACEMENTS.REDACTED_VALUE;
    } else {
      output[key] = sanitizeInternal(entryValue, depth + 1, seen);
    }
  }

  return output;
}

/**
 * Sanitiza un mensaje de texto plano antes de emitirlo en logs o respuestas HTTP.
 *
 * @param message - Mensaje original.
 * @returns Mensaje sanitizado conforme a PCI-DSS.
 */
export function sanitizeTextForLogs(message: string): string {
  return redactPanCandidates(message);
}

/**
 * Sanitiza recursivamente cualquier payload estructurado eliminando secretos y posibles PAN.
 *
 * @param payload - Objeto, arreglo o primitivo a registrar.
 * @returns Estructura segura sin datos sensibles.
 */
export function sanitizeForLogs(payload: unknown): unknown {
  return sanitizeInternal(payload, 0, new WeakSet<object>());
}
