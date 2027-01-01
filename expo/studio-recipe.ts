/** Portion scaling for explicit supplied ingredient lines. No account or storage access. */
export function ingredients(raw: string, from: number, to: number) {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 1 ||
    to < 1 ||
    from > 100 ||
    to > 100
  )
    throw Error("1 bis 100 Portionen wählen.");
  const lines = raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) =>
      line.replace(/^(\d+(?:[.,]\d+)?)(?=\s)/, (n) =>
        ((Number(n.replace(",", ".")) * to) / from).toLocaleString("de-DE", {
          maximumFractionDigits: 3,
        }),
      ),
    );
  if (!lines.length || lines.length > 20 || lines.some((l) => l.length > 120))
    throw Error("1 bis 20 Zutaten mit maximal 120 Zeichen angeben.");
  return lines;
}
