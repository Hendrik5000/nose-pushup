/** A number the way it is written in German, with a fixed count of decimals: 6,3 or 1.234,50. */
export function formatDecimal(value: number, decimals = 1): string {
  return value.toLocaleString("de-DE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}
