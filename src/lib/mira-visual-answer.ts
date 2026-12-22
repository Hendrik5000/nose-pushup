export const MIRA_VISUAL_SCHEMA_VERSION = 1 as const;
export const MIRA_VISUAL_MAX_ITEMS = 6;
export const MIRA_VISUAL_MAX_LIST_ITEMS = 8;
export const MIRA_VISUAL_MAX_VALUE = 1_000_000;

export type MiraVisualMetricGrid = {
  type: "metricGrid";
  schemaVersion: typeof MIRA_VISUAL_SCHEMA_VERSION;
  title: string;
  items: Array<{ label: string; value: string; detail?: string }>;
};

export type MiraVisualBarChart = {
  type: "barChart";
  schemaVersion: typeof MIRA_VISUAL_SCHEMA_VERSION;
  title: string;
  unit?: MiraVisualUnit;
  items: Array<{ label: string; value: number }>;
};

export type MiraVisualUnit =
  | "%"
  | "€"
  | "km"
  | "m"
  | "cm"
  | "kg"
  | "g"
  | "kcal"
  | "h"
  | "min"
  | "s"
  | "W"
  | "°C"
  | "Punkte";

export type MiraVisualTranslatePair = {
  type: "translatePair";
  schemaVersion: typeof MIRA_VISUAL_SCHEMA_VERSION;
  sourceLanguage: string;
  targetLanguage: string;
  original: string;
  translation: string;
};

export type MiraVisualList = {
  type: "list";
  schemaVersion: typeof MIRA_VISUAL_SCHEMA_VERSION;
  title: string;
  items: Array<{ label: string; detail?: string }>;
};

export type MiraVisualDonut = {
  type: "donutChart";
  schemaVersion: typeof MIRA_VISUAL_SCHEMA_VERSION;
  title: string;
  items: Array<{ label: string; value: number }>;
};
export type MiraVisualComparison = {
  type: "comparisonTable";
  schemaVersion: typeof MIRA_VISUAL_SCHEMA_VERSION;
  title: string;
  columns: string[];
  rows: Array<{ label: string; values: string[] }>;
};
export type MiraVisualSteps = {
  type: "steps";
  schemaVersion: typeof MIRA_VISUAL_SCHEMA_VERSION;
  title: string;
  items: Array<{ label: string; detail?: string }>;
};

export type MiraVisualAnswer =
  | MiraVisualMetricGrid
  | MiraVisualBarChart
  | MiraVisualTranslatePair
  | MiraVisualList
  | MiraVisualDonut
  | MiraVisualComparison
  | MiraVisualSteps;

const UNITS = new Set<MiraVisualUnit>([
  "%",
  "€",
  "km",
  "m",
  "cm",
  "kg",
  "g",
  "kcal",
  "h",
  "min",
  "s",
  "W",
  "°C",
  "Punkte",
]);

/** Parse only the finite, versioned shapes rendered by Mira's fixed React card. */
export function validateMiraVisualAnswer(value: unknown): MiraVisualAnswer | null {
  if (!isRecord(value) || value.schemaVersion !== MIRA_VISUAL_SCHEMA_VERSION) return null;

  if (value.type === "metricGrid") {
    if (!hasExactKeys(value, ["type", "schemaVersion", "title", "items"])) return null;
    const title = safeText(value.title, 80);
    const items = validateMetricItems(value.items);
    if (!title || !items) return null;
    return { type: "metricGrid", schemaVersion: MIRA_VISUAL_SCHEMA_VERSION, title, items };
  }

  if (value.type === "list") {
    if (!hasExactKeys(value, ["type", "schemaVersion", "title", "items"])) return null;
    const title = safeText(value.title, 80);
    const items = validateListItems(value.items);
    if (!title || !items) return null;
    return { type: "list", schemaVersion: MIRA_VISUAL_SCHEMA_VERSION, title, items };
  }

  if (value.type === "barChart") {
    if (!hasExactKeys(value, ["type", "schemaVersion", "title", "items"], ["unit"])) return null;
    const title = safeText(value.title, 80);
    const items = validateBarItems(value.items);
    const unit = value.unit;
    if (
      !title ||
      !items ||
      (unit !== undefined && (typeof unit !== "string" || !UNITS.has(unit as MiraVisualUnit))) ||
      !items.some((item) => item.value > 0)
    )
      return null;
    return {
      type: "barChart",
      schemaVersion: MIRA_VISUAL_SCHEMA_VERSION,
      title,
      ...(unit ? { unit: unit as MiraVisualUnit } : {}),
      items,
    };
  }

  if (value.type === "donutChart") {
    if (!hasExactKeys(value, ["type", "schemaVersion", "title", "items"])) return null;
    const title = safeText(value.title, 80);
    const items = validateBarItems(value.items);
    if (
      !title ||
      !items ||
      items.some((item) => item.value > 100) ||
      new Set(items.map((item) => item.label.toLocaleLowerCase("de-DE"))).size !== items.length ||
      items.reduce((sum, item) => sum + Math.round(item.value * 100), 0) !== 10000
    )
      return null;
    return { type: "donutChart", schemaVersion: MIRA_VISUAL_SCHEMA_VERSION, title, items };
  }
  if (value.type === "steps") {
    if (!hasExactKeys(value, ["type", "schemaVersion", "title", "items"])) return null;
    const title = safeText(value.title, 80);
    const items = validateListItems(value.items);
    if (!title || !items) return null;
    return { type: "steps", schemaVersion: MIRA_VISUAL_SCHEMA_VERSION, title, items };
  }
  if (value.type === "comparisonTable") {
    if (!hasExactKeys(value, ["type", "schemaVersion", "title", "columns", "rows"])) return null;
    const title = safeText(value.title, 80);
    if (
      !title ||
      !Array.isArray(value.columns) ||
      value.columns.length < 2 ||
      value.columns.length > 3 ||
      !Array.isArray(value.rows) ||
      value.rows.length < 1 ||
      value.rows.length > 6
    )
      return null;
    const columns = value.columns.map((column) => safeText(column, 36));
    if (columns.some((column) => !column) || new Set(columns).size !== columns.length) return null;
    const rows: MiraVisualComparison["rows"] = [];
    for (const row of value.rows) {
      if (
        !isRecord(row) ||
        !hasExactKeys(row, ["label", "values"]) ||
        !Array.isArray(row.values) ||
        row.values.length !== columns.length
      )
        return null;
      const label = safeText(row.label, 48);
      const values = row.values.map((cell) => safeText(cell, 100));
      if (!label || values.some((cell) => !cell)) return null;
      rows.push({ label, values: values as string[] });
    }
    return {
      type: "comparisonTable",
      schemaVersion: MIRA_VISUAL_SCHEMA_VERSION,
      title,
      columns: columns as string[],
      rows,
    };
  }

  if (value.type === "translatePair") {
    if (
      !hasExactKeys(value, [
        "type",
        "schemaVersion",
        "sourceLanguage",
        "targetLanguage",
        "original",
        "translation",
      ])
    )
      return null;
    const sourceLanguage = safeText(value.sourceLanguage, 24);
    const targetLanguage = safeText(value.targetLanguage, 24);
    const original = safeLongText(value.original, 1200);
    const translation = safeLongText(value.translation, 1200);
    if (!sourceLanguage || !targetLanguage || !original || !translation) return null;
    return {
      type: "translatePair",
      schemaVersion: MIRA_VISUAL_SCHEMA_VERSION,
      sourceLanguage,
      targetLanguage,
      original,
      translation,
    };
  }

  return null;
}

function validateMetricItems(value: unknown): MiraVisualMetricGrid["items"] | null {
  if (!Array.isArray(value) || value.length < 2 || value.length > MIRA_VISUAL_MAX_ITEMS)
    return null;
  const items: MiraVisualMetricGrid["items"] = [];
  for (const candidate of value) {
    if (!isRecord(candidate) || !hasExactKeys(candidate, ["label", "value"], ["detail"]))
      return null;
    const label = safeText(candidate.label, 32);
    const metricValue = safeText(candidate.value, 32);
    const detail = candidate.detail === undefined ? undefined : safeText(candidate.detail, 60);
    if (!label || !metricValue || (candidate.detail !== undefined && !detail)) return null;
    items.push({ label, value: metricValue, ...(detail ? { detail } : {}) });
  }
  return items;
}

function validateBarItems(value: unknown): MiraVisualBarChart["items"] | null {
  if (!Array.isArray(value) || value.length < 2 || value.length > MIRA_VISUAL_MAX_ITEMS)
    return null;
  const items: MiraVisualBarChart["items"] = [];
  for (const candidate of value) {
    if (!isRecord(candidate) || !hasExactKeys(candidate, ["label", "value"])) return null;
    const label = safeText(candidate.label, 32);
    if (
      !label ||
      typeof candidate.value !== "number" ||
      !Number.isFinite(candidate.value) ||
      candidate.value < 0 ||
      candidate.value > MIRA_VISUAL_MAX_VALUE ||
      Math.round(candidate.value * 100) / 100 !== candidate.value
    )
      return null;
    items.push({ label, value: candidate.value });
  }
  return items;
}

function validateListItems(value: unknown): MiraVisualList["items"] | null {
  if (!Array.isArray(value) || value.length < 2 || value.length > MIRA_VISUAL_MAX_LIST_ITEMS)
    return null;
  const items: MiraVisualList["items"] = [];
  for (const candidate of value) {
    if (!isRecord(candidate) || !hasExactKeys(candidate, ["label"], ["detail"])) return null;
    const label = safeText(candidate.label, 60);
    const detail = candidate.detail === undefined ? undefined : safeText(candidate.detail, 120);
    if (!label || (candidate.detail !== undefined && !detail)) return null;
    items.push({ label, ...(detail ? { detail } : {}) });
  }
  return items;
}

function safeLongText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (
    text.length < 1 ||
    text.length > maxLength ||
    /[<>]/.test(text) ||
    [...text].some(
      (character) =>
        (character.charCodeAt(0) <= 31 && character !== "\n" && character !== "\t") ||
        character.charCodeAt(0) === 127,
    ) ||
    /(?:https?:\/\/|www\.)/i.test(text)
  )
    return null;
  return text;
}

function safeText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (
    text.length < 1 ||
    text.length > maxLength ||
    /[<>]/.test(text) ||
    [...text].some(
      (character) => character.charCodeAt(0) <= 31 || character.charCodeAt(0) === 127,
    ) ||
    /(?:https?:\/\/|www\.)/i.test(text)
  )
    return null;
  return text;
}

function hasExactKeys(
  value: Record<string, unknown>,
  required: string[],
  optional: string[] = [],
): boolean {
  const allowed = new Set([...required, ...optional]);
  const keys = Object.keys(value);
  return (
    required.every((key) => Object.prototype.hasOwnProperty.call(value, key)) &&
    keys.every((key) => allowed.has(key))
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export const MIRA_VISUAL_INSTRUCTIONS = [
  "Visuelle Beantwortung: Nutze bei Übersichten, Vergleichsfragen, Abläufen, Übersetzungen und nachvollziehbaren Zahlen standardmäßig eine passende visuelle Alo-Karte; wenn der Nutzer ausdrücklich eine Visualisierung möchte, bevorzuge eine passende Karte. Bei einer einfachen Antwort, Code oder fehlender Datengrundlage bleibt Klartext besser. Wenn du visualisierst, antworte als JSON-Objekt mit dem vollständigen normalen reply und genau einem visual-Objekt.",
  'Erlaubte Formen: {"reply":"...","visual":{"type":"metricGrid","schemaVersion":1,"title":"...","items":[{"label":"...","value":"..."},{"label":"...","value":"..."}]}} oder {"reply":"...","visual":{"type":"barChart","schemaVersion":1,"title":"...","unit":"km","items":[{"label":"...","value":2.5},{"label":"...","value":5}]}} oder {"reply":"...","visual":{"type":"translatePair","schemaVersion":1,"sourceLanguage":"...","targetLanguage":"...","original":"...","translation":"..."}} oder {"reply":"...","visual":{"type":"list","schemaVersion":1,"title":"...","items":[{"label":"...","detail":"..."},{"label":"..."}]}}.',
  "metricGrid hat 2–6 items mit nur label, value und optional detail (Text); barChart hat 2–6 items mit nur label und value, optional unit ausschließlich aus %, €, km, m, cm, kg, g, kcal, h, min, s, W, °C, Punkte; list hat 2–8 items mit nur label und optional detail (Text) für Aufzählungen ohne Zahlen. Keine weiteren Felder.",
  'Zusätzliche Optionen: {"reply":"...","visual":{"type":"donutChart","schemaVersion":1,"title":"...","items":[{"label":"A","value":60},{"label":"B","value":40}]}} für echte Prozentanteile; {"reply":"...","visual":{"type":"steps","schemaVersion":1,"title":"...","items":[{"label":"...","detail":"..."},{"label":"..."}]}} für Reihenfolge; {"reply":"...","visual":{"type":"comparisonTable","schemaVersion":1,"title":"...","columns":["Option A","Option B"],"rows":[{"label":"Merkmal","values":["...","..."]}]}} für nachprüfbare Vergleiche. Donut: 2–6 eindeutige Anteile von 0 bis 100, Summe genau 100; Schritte: 2–8; Vergleich: 2–3 Spalten, 1–6 Zeilen, pro Zeile genau ein Wert je Spalte. Unbekannte Vergleichswerte benenne als unbekannt.',
  "Zahlen im barChart und donutChart müssen aus der Nutzereingabe oder ausdrücklich freigegebenem Kontext stammen; einfache Rechnungen daraus sind nur erlaubt, wenn du sie im reply nachvollziehbar erklärst.",
  "Erfinde keine Messwerte, persönlichen Daten, Vergleiche oder Live-Daten. Fehlen belegte Zahlen oder hilft ein Bild nicht, antworte im normalen Textformat und lasse visual weg.",
  "translatePair nur bei echten Übersetzungs- oder Sprachwünschen: original ist der wortgetreue Ausgangstext aus der Nutzereingabe oder dem Chat, translation die Übersetzung, sourceLanguage/targetLanguage kurz benennt. Erfinde keinen Inhalt; bei sehr langen Texten fasse zusammen und sage das im reply.",
  "Keine URLs, HTML, JavaScript, Iframes, Einbettungen oder ausführbaren Inhalte; die Visuals werden ausschließlich als feste Alo-Karten gerendert.",
].join(" ");
