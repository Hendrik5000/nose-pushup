/** Pure Spotlight answer. No provider, storage, dynamic evaluation or network access. */
export type SpotlightAnswer = {
  kind: "calculation" | "conversion";
  input: string;
  value: number;
  text: string;
  approximate: boolean;
  unit?: string;
};

const LIMIT = 1e15;
const valid = (value: number) => Number.isFinite(value) && Math.abs(value) <= LIMIT;
const numeric = String.raw`(?:\d+(?:[.,]\d+)?|[.,]\d+)`;
const signed = String.raw`[+-]?${numeric}`;
const decimal = (value: string) => Number(value.replace(",", "."));

/** Recursive descent on a bounded, fully consumed expression: sum, product, unary, primary. */
function calculate(input: string): number | null {
  // Whitespace must not turn two separate numbers into one larger number.
  if (/[\d.,]\s+[\d.,]/.test(input)) return null;
  const expression = input.replace(/×|·/g, "*").replace(/÷/g, "/").replace(/\s+/g, "");
  const percentOf = new RegExp(`^(${signed})%von(${signed})$`, "i").exec(expression);
  if (percentOf) {
    const fraction = decimal(percentOf[1]);
    const amount = decimal(percentOf[2]);
    const value = (fraction / 100) * amount;
    return valid(fraction) && valid(amount) && valid(value) ? value : null;
  }
  if (!/^[0-9.,+*/()%=-]+$/.test(expression)) return null;
  const source = expression.replace(/^=/, "").replace(/=$/, "");
  let at = 0;
  let hasOperation = false;
  const bound = (value: number) => {
    if (!valid(value)) throw new Error("Result out of range");
    return value;
  };
  const consume = (token: string) => {
    if (source[at] !== token) return false;
    at++;
    return true;
  };
  function primary(): number {
    let value: number;
    if (consume("(")) {
      value = sum();
      if (!consume(")")) throw new Error("Missing closing parenthesis");
    } else {
      const match = new RegExp(`^${numeric}`).exec(source.slice(at));
      if (!match) throw new Error("Number expected");
      at += match[0].length;
      value = bound(decimal(match[0]));
    }
    if (consume("%")) {
      hasOperation = true;
      return value / 100;
    }
    return value;
  }
  function unary(): number {
    if (consume("+")) return unary();
    if (consume("-")) return -unary();
    return primary();
  }
  function product(): number {
    let value = unary();
    while (source[at] === "*" || source[at] === "/") {
      const op = source[at++];
      hasOperation = true;
      const next = unary();
      if (op === "/" && next === 0) throw new Error("Division by zero");
      value = bound(op === "*" ? value * next : value / next);
    }
    return value;
  }
  function sum(): number {
    let value = product();
    while (source[at] === "+" || source[at] === "-") {
      const op = source[at++];
      hasOperation = true;
      const next = product();
      value = bound(op === "+" ? value + next : value - next);
    }
    return value;
  }
  try {
    const value = sum();
    return at === source.length && hasOperation && valid(value) ? value : null;
  } catch {
    return null;
  }
}

type Unit = {
  label: string;
  dimension: "length" | "mass" | "volume" | "duration" | "area" | "speed" | "temperature";
  scale: number;
  offset?: number;
};

const unitDefinitions: ReadonlyArray<[string, Unit]> = [
  ["mm millimeter", { label: "mm", dimension: "length", scale: 0.001 }],
  ["cm zentimeter", { label: "cm", dimension: "length", scale: 0.01 }],
  ["m meter", { label: "m", dimension: "length", scale: 1 }],
  ["km kilometer", { label: "km", dimension: "length", scale: 1000 }],
  ["in inch zoll", { label: "in", dimension: "length", scale: 0.0254 }],
  ["ft fuß feet foot", { label: "ft", dimension: "length", scale: 0.3048 }],
  ["yd yard", { label: "yd", dimension: "length", scale: 0.9144 }],
  ["mi meile meilen", { label: "mi", dimension: "length", scale: 1609.344 }],
  ["mg milligramm", { label: "mg", dimension: "mass", scale: 0.000001 }],
  ["g gramm", { label: "g", dimension: "mass", scale: 0.001 }],
  ["kg kilogramm", { label: "kg", dimension: "mass", scale: 1 }],
  ["t tonne tonnen", { label: "t", dimension: "mass", scale: 1000 }],
  ["lb lbs", { label: "lb", dimension: "mass", scale: 0.45359237 }],
  ["oz unze unzen", { label: "oz", dimension: "mass", scale: 0.028349523125 }],
  ["ml milliliter", { label: "ml", dimension: "volume", scale: 0.001 }],
  ["cl zentiliter", { label: "cl", dimension: "volume", scale: 0.01 }],
  ["dl deziliter", { label: "dl", dimension: "volume", scale: 0.1 }],
  ["l liter", { label: "l", dimension: "volume", scale: 1 }],
  ["ms millisekunde millisekunden", { label: "ms", dimension: "duration", scale: 0.001 }],
  ["s sek sekunde sekunden", { label: "s", dimension: "duration", scale: 1 }],
  ["min minute minuten", { label: "min", dimension: "duration", scale: 60 }],
  ["h std stunde stunden", { label: "h", dimension: "duration", scale: 3600 }],
  ["d tag tage", { label: "d", dimension: "duration", scale: 86400 }],
  ["cm² cm2", { label: "cm²", dimension: "area", scale: 0.0001 }],
  ["m² m2", { label: "m²", dimension: "area", scale: 1 }],
  ["ha hektar", { label: "ha", dimension: "area", scale: 10000 }],
  ["km² km2", { label: "km²", dimension: "area", scale: 1000000 }],
  ["m/s", { label: "m/s", dimension: "speed", scale: 1 }],
  ["km/h kmh", { label: "km/h", dimension: "speed", scale: 1 / 3.6 }],
  ["mph", { label: "mph", dimension: "speed", scale: 0.44704 }],
  ["°c c celsius", { label: "°C", dimension: "temperature", scale: 1, offset: 273.15 }],
  [
    "°f f fahrenheit",
    { label: "°F", dimension: "temperature", scale: 5 / 9, offset: 255.3722222222222 },
  ],
  ["k kelvin", { label: "K", dimension: "temperature", scale: 1 }],
];
const units = new Map(
  unitDefinitions.flatMap(([names, unit]) => names.split(" ").map((name) => [name, unit] as const)),
);

function convert(input: string): { value: number; unit: string } | null {
  const match = new RegExp(
    `^(${signed})\\s*([\\p{L}°²2/]+)(?:\\s+(?:in|zu|nach|to)\\s+|\\s*[=→]\\s*)([\\p{L}°²2/]+)$`,
    "iu",
  ).exec(input);
  if (!match) return null;
  const value = decimal(match[1]);
  const from = units.get(match[2].toLocaleLowerCase("de-DE"));
  const to = units.get(match[3].toLocaleLowerCase("de-DE"));
  if (!from || !to || from.dimension !== to.dimension || !valid(value)) return null;
  let base = value * from.scale + (from.offset ?? 0);
  if (!valid(base)) return null;
  if (from.dimension === "temperature") {
    const minimum = from.label === "°C" ? -273.15 : from.label === "°F" ? -459.67 : 0;
    if (value < minimum) return null;
    // Only roundoff for a valid absolute temperature may be clamped here.
    base = Math.max(0, base);
  }
  const result = (base - (to.offset ?? 0)) / to.scale;
  return valid(result) ? { value: result, unit: to.label } : null;
}

function format(value: number) {
  const digits = Number.isSafeInteger(value) ? 16 : 12;
  const rounded = Number(value.toPrecision(digits));
  const significantDifference =
    Math.abs(value - rounded) > Math.max(Math.abs(value) * Number.EPSILON * 8, Number.MIN_VALUE);
  const scientific = rounded !== 0 && Math.abs(rounded) < 1e-8;
  const text = new Intl.NumberFormat("de-DE", {
    maximumSignificantDigits: digits,
    useGrouping: false,
    notation: scientific ? "scientific" : "standard",
  }).format(rounded === 0 ? 0 : rounded);
  return { text, approximate: significantDifference };
}

export function spotlightAnswer(input: string): SpotlightAnswer | null {
  if (typeof input !== "string") return null;
  const query = input.trim().replace(/−/g, "-");
  if (!query || query.length > 120) return null;
  const converted = convert(query);
  if (converted) {
    const result = format(converted.value);
    return {
      kind: "conversion",
      input: query,
      value: converted.value,
      unit: converted.unit,
      text: `${result.text} ${converted.unit}`,
      approximate: result.approximate,
    };
  }
  const value = calculate(query);
  return value === null ? null : { kind: "calculation", input: query, value, ...format(value) };
}
