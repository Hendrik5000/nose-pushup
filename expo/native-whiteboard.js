export const BOARD = Object.freeze({ width: 900, height: 600, paper: "#121212" });
export const BOARD_PENS = Object.freeze([
  ["Weiß", "#ffffff"],
  ["Blau", "#7cc7ff"],
  ["Grün", "#7ee0a0"],
  ["Gelb", "#ffd75e"],
  ["Rot", "#ff8a80"],
  ["Radierer", BOARD.paper],
]);
export const BOARD_LIMIT = 10000;
const id = (v) => typeof v === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const safeText = (v, max) =>
  typeof v === "string" && v.length <= max && !/[\x00-\x08\x0b-\x0c\x0e-\x1f\x7f]/.test(v);
function encodePoint(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return "";
  const code = (v, max) =>
    Math.round(Math.max(0, Math.min(v, max)))
      .toString(36)
      .padStart(2, "0");
  return code(x, BOARD.width) + code(y, BOARD.height);
}
export function normalizedPoint(x, y, w, h) {
  return Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0
    ? encodePoint((x * BOARD.width) / w, (y * BOARD.height) / h)
    : "";
}
export function decodedPoints(s) {
  if (
    typeof s !== "string" ||
    s.length < 4 ||
    s.length > 1600 ||
    s.length % 4 ||
    !/^[0-9a-z]+$/.test(s)
  )
    return null;
  const points = [];
  for (let i = 0; i < s.length; i += 4) {
    const x = parseInt(s.slice(i, i + 2), 36),
      y = parseInt(s.slice(i + 2, i + 4), 36);
    if (x > BOARD.width || y > BOARD.height) return null;
    points.push([x, y]);
  }
  return points;
}
export function validStrokes(rows) {
  return (
    Array.isArray(rows) &&
    rows.length <= 60 &&
    rows.every(
      (s) =>
        s &&
        Object.keys(s).length === 2 &&
        Number.isInteger(s.pen) &&
        s.pen >= 0 &&
        s.pen < BOARD_PENS.length &&
        decodedPoints(s.points),
    ) &&
    rows.reduce((a, s) => a + s.points.length, 0) <= 4800
  );
}
export function addBoardPoint(strokes, pen, point, continued) {
  if (
    !validStrokes(strokes) ||
    !Number.isInteger(pen) ||
    pen < 0 ||
    pen >= BOARD_PENS.length ||
    !decodedPoints(point) ||
    point.length !== 4
  )
    return strokes;
  const last = strokes.at(-1);
  let next;
  if (continued && last?.pen === pen) {
    if (last.points.slice(-4) === point) return strokes;
    next = [...strokes.slice(0, -1), { pen, points: last.points + point }];
  } else next = [...strokes, { pen, points: point }];
  return validStrokes(next) ? next : strokes;
}
export function boardPath(stroke) {
  const points = decodedPoints(stroke.points);
  if (!points) return "";
  return "M" + points.map((p) => p.join(" ")).join(" L") + (points.length === 1 ? " l0.01 0" : "");
}
export function cursorPoint(x, y) {
  return encodePoint(x, y);
}
export function boardRowsValid(rows) {
  return (
    Array.isArray(rows) &&
    rows.length <= 20 &&
    rows.every(
      (r) =>
        r &&
        Object.keys(r).length === 5 &&
        id(r.id) &&
        id(r.version) &&
        safeText(r.title, 150) &&
        r.title.trim() === r.title &&
        !!r.title &&
        !/[\r\n\t]/.test(r.title) &&
        safeText(r.text, 2000) &&
        validStrokes(r.strokes),
    ) &&
    new Set(rows.map((r) => r.id)).size === rows.length &&
    JSON.stringify(rows).length <= BOARD_LIMIT
  );
}
export function changeBoard(rows, entry, version, remove = false) {
  if (!boardRowsValid(rows) || !entry || !id(version) || !id(entry.id))
    throw Error("Skizze prüfen.");
  const found = rows.find((r) => r.id === entry.id);
  if (found ? found.version !== entry.version : entry.version !== "" || remove)
    throw Error("Skizze inzwischen geändert. Bitte neu öffnen.");
  if (found?.version === version) throw Error("Neue Version erforderlich.");
  const next = remove
    ? rows.filter((r) => r.id !== entry.id)
    : [
        { id: entry.id, version, title: entry.title, text: entry.text, strokes: entry.strokes },
        ...rows.filter((r) => r.id !== entry.id),
      ];
  if (!boardRowsValid(next))
    throw Error("Gerätespeicher erreicht oder Skizze ungültig. Entwurf bleibt erhalten.");
  return next;
}
export function createBoardStore(storage) {
  const queue = new Map();
  function key(owner) {
    if (typeof owner !== "string" || !/^\w[\w.-]{0,79}$/.test(owner))
      throw Error("Ungültiges Konto.");
    return "tools.board." + owner;
  }
  function ensure(current) {
    if (!current()) throw Error("Konto oder Werkzeug gewechselt.");
  }
  function serial(k, work) {
    const next = (queue.get(k) || Promise.resolve()).catch(() => {}).then(work);
    queue.set(k, next);
    const cleanup = () => {
      if (queue.get(k) === next) queue.delete(k);
    };
    void next.then(cleanup, cleanup);
    return next;
  }
  async function get(k) {
    const raw = await storage.getItemAsync(k);
    if (raw !== null && (typeof raw !== "string" || raw.length > BOARD_LIMIT))
      throw Error("Gerätedaten nicht lesbar.");
    const rows = raw === null ? [] : JSON.parse(raw);
    if (!boardRowsValid(rows)) throw Error("Gerätedaten nicht lesbar.");
    return rows;
  }
  return {
    read(owner, current) {
      const k = key(owner);
      return serial(k, async () => {
        ensure(current);
        const rows = await get(k);
        ensure(current);
        return rows;
      });
    },
    change(owner, current, entry, version, remove) {
      const k = key(owner);
      return serial(k, async () => {
        ensure(current);
        const rows = await get(k);
        ensure(current);
        const next = changeBoard(rows, entry, version, remove);
        ensure(current);
        await storage.setItemAsync(k, JSON.stringify(next));
        ensure(current);
        return next;
      });
    },
  };
}
