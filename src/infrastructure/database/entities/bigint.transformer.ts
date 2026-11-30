import type { ValueTransformer } from 'typeorm';

export const bigIntTransformer: ValueTransformer = {
  /**
   * Serializa un monto `bigint` en centavos hacia texto para columnas `BIGINT` de PostgreSQL.
   *
   * @param value - Monto en centavos enteros o nulo.
   * @returns Representación decimal entera en texto o `null`.
   */
  to(value: bigint | null | undefined): string | null {
    if (value === null || value === undefined) {
      return null;
    }
    return value.toString();
  },

  /**
   * Deserializa el valor retornado por PostgreSQL (`string`/`number`/`bigint`) hacia `bigint`.
   *
   * @param value - Valor proveniente del driver `pg`.
   * @returns Monto en centavos como `bigint` (`0n` si es nulo).
   */
  from(value: string | number | bigint | null | undefined): bigint {
    if (value === null || value === undefined) {
      return 0n;
    }
    return BigInt(value);
  },
};
