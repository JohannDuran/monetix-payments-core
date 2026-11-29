import type { ValueTransformer } from 'typeorm';

export const bigIntTransformer: ValueTransformer = {
  to(value: bigint | null | undefined): string | null {
    if (value === null || value === undefined) {
      return null;
    }
    return value.toString();
  },
  from(value: string | number | bigint | null | undefined): bigint {
    if (value === null || value === undefined) {
      return 0n;
    }
    return BigInt(value);
  },
};
