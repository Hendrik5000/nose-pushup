/** A number the way it is written in German, with a fixed count of decimals: 6,3 or 1.234,50. */
export function formatDecimal(value: number, decimals = 1): string {
  return value.toLocaleString("de-DE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Only as many decimals as the number has: 60 or 62,5. */
export const formatPlain = (value: number, decimals = 2) =>
  value.toLocaleString("de-DE", { maximumFractionDigits: decimals });
