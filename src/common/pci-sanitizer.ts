import {
  PCI_SANITIZER_LIMITS,
  PCI_SANITIZER_PATTERNS,
  PCI_SANITIZER_REPLACEMENTS,
} from './pci-sanitizer.constants';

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

export function sanitizeTextForLogs(message: string): string {
  return redactPanCandidates(message);
}

export function sanitizeForLogs(payload: unknown): unknown {
  return sanitizeInternal(payload, 0, new WeakSet<object>());
}
