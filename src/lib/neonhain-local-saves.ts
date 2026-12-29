import { parseNeonhainFace, type NeonhainFace } from "./neonhain-face";

const MODELS = [
  "kaito",
  "comet",
  "transit",
  "chiron",
  "porsche911",
  "porscheTaycan",
  "porscheCayenne",
  "mercedesC",
  "mercedesG",
  "lindenSedan",
  "tevySedan",
  "marinaSpyder",
  "kammSUV",
  "vortexEV",
] as const;
const STYLES = {
  paint: ["stock", "petrol", "copper", "ice"],
  rim: ["stock", "bronze", "black"],
  seat: ["stock", "sand", "berry"],
  body: ["stock", "sport", "tour"],
} as const;
const TUNING = ["comfort", "allterrain", "track"] as const;
// Street life: magazine size per weapon, clothes per figure and the two dogs.
const WEAPON_MAGAZINES: Record<string, number> = {
  bat: 0,
  pistol: 15,
  heavy: 7,
  smg: 30,
  shotgun: 8,
  rifle: 30,
  sniper: 5,
  grenade: 1,
};
const OUTFITS = {
  kai: ["kai", "red", "polo", "hoodie", "suit", "courier", "builder", "medic"],
  lina: ["lina", "pink", "purple", "coat", "night", "office"],
} as const;
const PETS = ["beagle", "shepherd"] as const;
const RECEIPTS = ["wellen:meal", "wellen:outfit", "sonne:rhythm", "sonne:slalom"] as const;
export const NEONHAIN_SAVE_MAX = 16_384;
export const NEONHAIN_SAVE_SLOTS = [0, 1, 2] as const;
export type NeonhainSaveSlot = (typeof NEONHAIN_SAVE_SLOTS)[number];
type GarageCar = {
  model: string;
  color: string;
  original: string;
  fuel: number;
  damage: number;
  visual: Record<keyof typeof STYLES, string>;
};
export type NeonhainStreet = {
  look: keyof typeof OUTFITS;
  outfit: string;
  outfits: string[];
  cash: number;
  armor: number;
  contraband: number;
  weapons: [string, number, number][];
  pets: string[];
  pet: string | null;
};
export type NeonhainSaga = {
  step: number;
  choices: string;
  ending: number;
  side: number[];
  route: number;
  leg: number;
  beat?: number;
  elapsed?: number;
};
export function parseNeonhainSaga(value: unknown): NeonhainSaga | null {
  const step = field(value, "step"),
    choices = field(value, "choices"),
    ending = field(value, "ending"),
    side = field(value, "side"),
    route = field(value, "route"),
    leg = field(value, "leg");
  if (
    typeof step !== "number" ||
    !Number.isInteger(step) ||
    step < 0 ||
    step > 84 ||
    typeof choices !== "string" ||
    !/^[01]{0,11}$/.test(choices) ||
    choices.length !==
      [15, 26, 32, 35, 39, 53, 57, 67, 72, 74, 78].filter((n) => n < step).length ||
    typeof ending !== "number" ||
    !Number.isInteger(ending) ||
    ending < 0 ||
    ending > 5 ||
    !!ending !== (step === 84) ||
    !Array.isArray(side) ||
    side.length !== 10 ||
    !side.every((n) => Number.isInteger(n) && n >= 0 && n <= 10) ||
    typeof route !== "number" ||
    !Number.isInteger(route) ||
    route < -1 ||
    route > 10 ||
    (route === 10 && step === 84) ||
    (route >= 0 && route < 10 && side[route] === 10) ||
    (leg !== 0 && leg !== 1 && leg !== 2) ||
    (leg === 2 && route !== 10)
  )
    return null;
  const beat = field(value, "beat") ?? 0,
    elapsed = field(value, "elapsed") ?? 0;
  if (
    typeof beat !== "number" ||
    !Number.isInteger(beat) ||
    beat < 0 ||
    beat > 4 ||
    typeof elapsed !== "number" ||
    !Number.isInteger(elapsed) ||
    elapsed < 0 ||
    elapsed > 105
  )
    return null;
  return { step, choices, ending, side: side.slice(), route, leg, beat, elapsed };
}

export type NeonhainSave = {
  saga?: NeonhainSaga;
  version: 1;
  score: number;
  checkpoints: number;
  balance: number;
  active: GarageCar;
  activeBay: -1 | NeonhainSaveSlot;
  garage: (GarageCar | null)[];
  tuning: [string, string][];
  receipts: string[];
  face?: NeonhainFace;
  street?: NeonhainStreet;
};
type SlotRecord = { savedAt: string; game: NeonhainSave };
type Store = Pick<Storage, "getItem" | "setItem">;
const field = (x: unknown, key: string): unknown =>
  x !== null && typeof x === "object" && Object.hasOwn(x, key)
    ? (x as Record<string, unknown>)[key]
    : undefined;
const enumValue = (x: unknown, values: readonly string[]): x is string =>
  typeof x === "string" && values.includes(x);
const numberValue = (x: unknown, low: number, high: number): x is number =>
  typeof x === "number" && Number.isFinite(x) && x >= low && x <= high;
const colorValue = (x: unknown): x is string => typeof x === "string" && /^#[0-9a-f]{6}$/i.test(x);
function parseCar(raw: unknown): GarageCar | null {
  const model = field(raw, "model");
  const color = field(raw, "color");
  const original = field(raw, "original");
  const fuel = field(raw, "fuel");
  const damage = field(raw, "damage");
  const source = field(raw, "visual");
  if (
    !enumValue(model, MODELS) ||
    !colorValue(color) ||
    !colorValue(original) ||
    !numberValue(fuel, 0, 100) ||
    !numberValue(damage, 0, 100)
  )
    return null;
  const paint = field(source, "paint");
  const rim = field(source, "rim");
  const seat = field(source, "seat");
  const body = field(source, "body");
  if (
    !enumValue(paint, STYLES.paint) ||
    !enumValue(rim, STYLES.rim) ||
    !enumValue(seat, STYLES.seat) ||
    !enumValue(body, STYLES.body)
  )
    return null;
  return { model, color, original, fuel, damage, visual: { paint, rim, seat, body } };
}
const wholeValue = (x: unknown, high: number): x is number =>
  numberValue(x, 0, high) && Number.isInteger(x);
function uniqueList(x: unknown, allowed: readonly string[]): string[] | null {
  if (!Array.isArray(x) || x.length > allowed.length || new Set(x).size !== x.length) return null;
  return x.every((entry) => enumValue(entry, allowed)) ? [...x] : null;
}
function parseStreet(raw: unknown): NeonhainStreet | null {
  const look = field(raw, "look");
  const outfit = field(raw, "outfit");
  const outfits = uniqueList(field(raw, "outfits"), Object.values(OUTFITS).flat());
  const cash = field(raw, "cash");
  const armor = field(raw, "armor");
  const contraband = field(raw, "contraband");
  const pets = uniqueList(field(raw, "pets"), PETS);
  const pet = field(raw, "pet");
  const rawWeapons = field(raw, "weapons");
  if (
    (look !== "kai" && look !== "lina") ||
    !enumValue(outfit, OUTFITS[look]) ||
    !outfits?.includes(outfit) ||
    !wholeValue(cash, 10_000_000) ||
    !wholeValue(armor, 100) ||
    !wholeValue(contraband, 999) ||
    !pets ||
    (pet !== null && !(typeof pet === "string" && pets.includes(pet))) ||
    !Array.isArray(rawWeapons) ||
    rawWeapons.length > Object.keys(WEAPON_MAGAZINES).length
  )
    return null;
  const weapons: [string, number, number][] = [];
  for (const entry of rawWeapons) {
    if (!Array.isArray(entry) || entry.length !== 3) return null;
    const [id, loaded, stock] = entry as unknown[];
    if (
      !enumValue(id, Object.keys(WEAPON_MAGAZINES)) ||
      !wholeValue(loaded, WEAPON_MAGAZINES[id]) ||
      !wholeValue(stock, 9999) ||
      weapons.some(([owned]) => owned === id)
    )
      return null;
    weapons.push([id, loaded, stock]);
  }
  return { look, outfit, outfits, cash, armor, contraband, weapons, pets, pet };
}
export function normalizeNeonhainSave(value: unknown): NeonhainSave | null {
  if (field(value, "version") !== 1) return null;
  const score = field(value, "score");
  const checkpoints = field(value, "checkpoints");
  const balance = field(value, "balance");
  const active = parseCar(field(value, "active"));
  const activeBay = field(value, "activeBay");
  const slots = field(value, "garage");
  const rawTuning = field(value, "tuning");
  const rawReceipts = field(value, "receipts");
  if (
    !numberValue(score, 0, 10_000_000) ||
    !Number.isInteger(score) ||
    !numberValue(checkpoints, 0, 1_000_000) ||
    !Number.isInteger(checkpoints) ||
    !numberValue(balance, -10_000_000, 10_000_000) ||
    !Number.isInteger(balance) ||
    !active ||
    (activeBay !== -1 && activeBay !== 0 && activeBay !== 1 && activeBay !== 2) ||
    !Array.isArray(slots) ||
    slots.length !== 3 ||
    !Array.isArray(rawTuning) ||
    rawTuning.length > MODELS.length ||
    !Array.isArray(rawReceipts) ||
    rawReceipts.length > RECEIPTS.length
  )
    return null;
  const garage: (GarageCar | null)[] = [];
  for (const raw of slots) {
    const car = raw === null ? null : parseCar(raw);
    if (raw !== null && !car) return null;
    garage.push(car);
  }
  if (activeBay !== -1 && !garage[activeBay]) return null;
  const tuning: [string, string][] = [];
  for (const pair of rawTuning) {
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      !enumValue(pair[0], MODELS) ||
      !enumValue(pair[1], TUNING) ||
      tuning.some(([model]) => model === pair[0])
    )
      return null;
    tuning.push([pair[0], pair[1]]);
  }
  const receipts: string[] = [];
  for (const receipt of rawReceipts) {
    if (!enumValue(receipt, RECEIPTS) || receipts.includes(receipt)) return null;
    receipts.push(receipt);
  }
  const rawSaga = field(value, "saga");
  const saga = rawSaga === undefined ? undefined : parseNeonhainSaga(rawSaga);
  if (saga === null) return null;
  const rawFace = field(value, "face");
  const face = rawFace === undefined ? undefined : parseNeonhainFace(rawFace);
  if (face === null) return null;
  const rawStreet = field(value, "street");
  const street = rawStreet === undefined ? undefined : parseStreet(rawStreet);
  if (street === null) return null;
  return {
    version: 1,
    score,
    checkpoints,
    balance,
    active,
    activeBay,
    garage,
    tuning,
    receipts,
    ...(saga ? { saga } : {}),
    ...(face ? { face } : {}),
    ...(street ? { street } : {}),
  };
}
function saveKey(userId: string, slot: NeonhainSaveSlot) {
  if (!/^[\w-]{1,128}$/.test(userId) || !NEONHAIN_SAVE_SLOTS.includes(slot)) return null;
  return "alo:neonhain:local-save:v1:" + userId + ":" + slot;
}
export function readNeonhainSlot(
  store: Store,
  userId: string,
  slot: NeonhainSaveSlot,
): SlotRecord | null {
  const key = saveKey(userId, slot);
  if (!key) return null;
  try {
    const text = store.getItem(key);
    if (!text || text.length > NEONHAIN_SAVE_MAX) return null;
    const record = JSON.parse(text) as unknown;
    const game = normalizeNeonhainSave(field(record, "game"));
    const savedAt = field(record, "savedAt");
    if (!game || typeof savedAt !== "string" || !Number.isFinite(Date.parse(savedAt))) return null;
    return { savedAt, game };
  } catch {
    return null;
  }
}
export function writeNeonhainSlot(
  store: Store,
  userId: string,
  slot: NeonhainSaveSlot,
  input: unknown,
): boolean {
  const key = saveKey(userId, slot);
  const game = normalizeNeonhainSave(input);
  if (!key || !game) return false;
  try {
    store.setItem(key, JSON.stringify({ savedAt: new Date().toISOString(), game }));
    return true;
  } catch {
    return false;
  }
}
export function parseNeonhainExport(text: string): NeonhainSave | null {
  if (text.length > NEONHAIN_SAVE_MAX) return null;
  try {
    return normalizeNeonhainSave(JSON.parse(text));
  } catch {
    return null;
  }
}
export function neonhainSaveReply(
  event: Pick<MessageEvent, "origin" | "source" | "data">,
  frame: Window | null,
  token: string,
  type: "capture" | "restore",
): { ok: boolean; game: NeonhainSave | null } | null {
  if (!frame || event.origin !== "null" || event.source !== frame || !token) return null;
  if (
    field(event.data, "type") !== "alo:neonhain:save-reply:v1" ||
    field(event.data, "token") !== token ||
    field(event.data, "action") !== type
  )
    return null;
  if (field(event.data, "ok") !== true) return { ok: false, game: null };
  const game = type === "capture" ? normalizeNeonhainSave(field(event.data, "game")) : null;
  return { ok: type === "restore" || !!game, game };
}
