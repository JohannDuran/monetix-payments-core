export const PCI_SANITIZER_REPLACEMENTS = {
  REDACTED_VALUE: '[REDACTED]',
  REDACTED_PAN: '[REDACTED_PAN]',
  CIRCULAR_REF: '[CIRCULAR]',
} as const;

export const PCI_SANITIZER_LIMITS = {
  MAX_DEPTH: 6,
  MIN_PAN_DIGITS: 13,
  MAX_PAN_DIGITS: 19,
} as const;

export const PCI_SANITIZER_PATTERNS = {
  /** Detecta secuencias numéricas de 13 a 19 dígitos (posibles PAN con espacios o guiones) */
  PAN_CANDIDATE: /\b(?:\d[ -]?){13,19}\b/g,
  NON_DIGIT: /\D/g,
  /** Claves sensibles que jamás deben exponerse en logs ni respuestas de error */
  SENSITIVE_KEY:
    /(authorization|cookie|password|passwd|secret|token|apikey|api_key|privatekey|private_key|cardnumber|card_number|securitycode|security_code|magneticstripe|magnetic_stripe|\bpan\b|\bpin\b)/i,
} as const;
