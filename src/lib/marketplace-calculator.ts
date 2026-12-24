export type CalculatorOperation = "add" | "subtract" | "multiply" | "divide" | "min" | "max";
export type CalculatorExpression =
  | { input: string }
  | { value: number }
  | { op: CalculatorOperation; args: readonly [CalculatorExpression, CalculatorExpression] };
export type CalculatorInput = Readonly<{ id: string; label: string; unit: string }>;
export type CalculatorResult = Readonly<{
  label: string;
  unit: string;
  expression: CalculatorExpression;
  decimals: number;
}>;
const operations = ["add", "subtract", "multiply", "divide", "min", "max"] as const;
const bound = 1e9;
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const keys = (value: Record<string, unknown>, expected: string[]) =>
  Object.keys(value).length === expected.length &&
  expected.every((key) => Object.hasOwn(value, key));
export function parseCalculatorExpression(
  value: unknown,
  inputIds: readonly string[],
): CalculatorExpression {
  let remaining = 20;
  const parse = (item: unknown, depth: number): CalculatorExpression => {
    if (--remaining < 0 || depth > 4 || !record(item))
      throw new Error("Ungültige oder zu komplexe Rechner-Formel.");
    if (keys(item, ["input"]) && typeof item.input === "string" && inputIds.includes(item.input))
      return Object.freeze({ input: item.input });
    if (
      keys(item, ["value"]) &&
      typeof item.value === "number" &&
      Number.isFinite(item.value) &&
      Math.abs(item.value) <= bound
    )
      return Object.freeze({ value: item.value });
    if (
      keys(item, ["op", "args"]) &&
      typeof item.op === "string" &&
      (operations as readonly string[]).includes(item.op) &&
      Array.isArray(item.args) &&
      item.args.length === 2
    ) {
      const args = Object.freeze([
        parse(item.args[0], depth + 1),
        parse(item.args[1], depth + 1),
      ] as const);
      return Object.freeze({ op: item.op as CalculatorOperation, args });
    }
    throw new Error("Rechner-Formel enthält eine unbekannte Eingabe oder Operation.");
  };
  return parse(value, 0);
}
export function parseCalculatorNumber(raw: string): number | null {
  const clean = raw.trim();
  if (!/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(clean)) return null;
  const number = Number(clean.replace(",", "."));
  return Number.isFinite(number) && Math.abs(number) <= bound ? number : null;
}
export function calculateMarketplaceResult(
  expression: CalculatorExpression,
  inputs: Readonly<Record<string, number | null>>,
): number | null {
  const calculate = (item: CalculatorExpression): number | null => {
    if ("input" in item) return inputs[item.input] ?? null;
    if ("value" in item) return item.value;
    const a = calculate(item.args[0]),
      b = calculate(item.args[1]);
    if (a === null || b === null) return null;
    let result: number;
    switch (item.op) {
      case "add":
        result = a + b;
        break;
      case "subtract":
        result = a - b;
        break;
      case "multiply":
        result = a * b;
        break;
      case "divide":
        if (b === 0) return null;
        result = a / b;
        break;
      case "min":
        result = Math.min(a, b);
        break;
      case "max":
        result = Math.max(a, b);
        break;
    }
    return Number.isFinite(result) && Math.abs(result) <= bound ? result : null;
  };
  return calculate(expression);
}
