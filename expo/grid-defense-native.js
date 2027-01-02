// Native simulation of Alo's fictional Grid Defense arcade board.
// The HTML server document is not embedded or requested by the Android app.
export const COLS = 13;
export const ROWS = 9;
export const TILE = 64;
export const WIDTH = COLS * TILE;
export const HEIGHT = ROWS * TILE;
export const ROUTE = [
  [-1, 4],
  [4, 4],
  [4, 7],
  [9, 7],
  [9, 2],
  [13, 2],
].map(([x, y]) => [(x + 0.5) * TILE, (y + 0.5) * TILE]);
const lengths = ROUTE.slice(1).map(([x, y], i) => Math.hypot(x - ROUTE[i][0], y - ROUTE[i][1]));
export const PATH_LENGTH = lengths.reduce((n, v) => n + v, 0);
export const TOWERS = Object.freeze({
  pulse: {
    label: "Impulsturm",
    short: "P",
    cost: 70,
    radius: 166,
    power: 23,
    interval: 0.78,
    travel: 440,
    color: "#58d8cb",
  },
  rapid: {
    label: "Schnellfeuer",
    short: "S",
    cost: 95,
    radius: 145,
    power: 9,
    interval: 0.24,
    travel: 540,
    color: "#84aaff",
  },
  mortar: {
    label: "Mörserturm",
    short: "M",
    cost: 125,
    radius: 214,
    power: 62,
    interval: 1.55,
    travel: 310,
    color: "#ffad73",
  },
  chill: {
    label: "Kälteturm",
    short: "K",
    cost: 105,
    radius: 174,
    power: 11,
    interval: 0.92,
    travel: 390,
    color: "#a9e9ff",
    freeze: 0.56,
    freezeTime: 1.7,
  },
});
export const ENEMIES = Object.freeze({
  basic: { label: "Standard", hp: 74, speed: 48, reward: 16, drain: 12, color: "#ffbd75" },
  runner: { label: "Schnell", hp: 48, speed: 78, reward: 19, drain: 9, color: "#ff7c87" },
  armor: { label: "Gepanzert", hp: 190, speed: 33, reward: 29, drain: 22, color: "#c38cff" },
});
export const isRoute = (x, y) =>
  (y === 4 && x <= 4) ||
  (x === 4 && y >= 4 && y <= 7) ||
  (y === 7 && x >= 4 && x <= 9) ||
  (x === 9 && y >= 2 && y <= 7) ||
  (y === 2 && x >= 9);
export function positionAt(distance) {
  let left = Math.max(0, distance);
  for (let i = 0; i < lengths.length; i++) {
    const [x, y] = ROUTE[i],
      [nx, ny] = ROUTE[i + 1];
    if (left <= lengths[i])
      return { x: x + ((nx - x) * left) / lengths[i], y: y + ((ny - y) * left) / lengths[i] };
    left -= lengths[i];
  }
  const [x, y] = ROUTE[ROUTE.length - 1];
  return { x, y };
}
export function roster(wave) {
  return Array.from({ length: 6 + wave * 2 }, (_, i) =>
    wave >= 3 && i % 5 === 4 ? "armor" : wave >= 2 && i % 3 === 1 ? "runner" : "basic",
  );
}
export function freshGrid(previous) {
  return {
    wave: 0,
    completed: 0,
    core: 100,
    credits: 320,
    phase: "build",
    paused: false,
    confirming: false,
    queue: [],
    enemies: [],
    towers: [],
    pulses: [],
    selectedType: null,
    selectedId: null,
    spawnIn: 0,
    nextId: 1,
    best: previous?.best ?? 0,
    finished: previous?.finished ?? 0,
    aborted: previous?.aborted ?? 0,
    message: "Platziere deine Türme und starte die erste Welle.",
  };
}
export function hasProgress(g) {
  return g.wave > 0 || g.towers.length > 0 || g.credits !== 320;
}
export const locked = (g) => g.paused || g.confirming || g.phase === "lost";
export function resetGrid(g) {
  if (g.phase !== "lost" && hasProgress(g)) g.aborted++;
  return freshGrid(g);
}
export function chooseTower(g, type) {
  if (locked(g) || !Object.hasOwn(TOWERS, type)) return;
  g.selectedType = g.selectedType === type ? null : type;
  g.selectedId = null;
}
export function pressCell(g, x, y) {
  if (
    locked(g) ||
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    x < 0 ||
    y < 0 ||
    x >= COLS ||
    y >= ROWS
  )
    return;
  const occupied = g.towers.find((t) => t.x === x && t.y === y);
  if (occupied) {
    g.selectedType = null;
    g.selectedId = occupied.id;
    return;
  }
  if (!g.selectedType) {
    g.message = "Wähle zuerst einen Turm aus der Verteidigungsliste.";
    return;
  }
  if (isRoute(x, y)) {
    g.message = "Auf dem Gegnerpfad kann kein Turm gebaut werden.";
    return;
  }
  const t = TOWERS[g.selectedType];
  if (g.credits < t.cost) {
    g.message = "Für den " + t.label + " fehlen Credits.";
    return;
  }
  g.credits -= t.cost;
  g.towers.push({ id: g.nextId++, type: g.selectedType, x, y, angle: -Math.PI / 2, wait: 0 });
  g.selectedId = null;
  g.message = t.label + " platziert. Baue weitere Türme oder starte die Welle.";
}
export function sellTower(g) {
  if (locked(g)) return;
  const i = g.towers.findIndex((t) => t.id === g.selectedId);
  if (i < 0) return;
  const [tower] = g.towers.splice(i, 1),
    t = TOWERS[tower.type];
  g.credits += Math.floor(t.cost / 2);
  g.selectedId = null;
  g.message = t.label + " verkauft; die Hälfte der Baukosten wurde zurückgegeben.";
}
export function startWave(g) {
  if (locked(g) || g.phase !== "build") return;
  g.wave++;
  g.phase = "wave";
  g.queue = roster(g.wave);
  g.spawnIn = 0.15;
  g.message = "Welle " + g.wave + " gestartet. Deine Türme greifen automatisch an.";
}
export function status(g) {
  const remaining = g.queue.length + g.enemies.length,
    active = g.phase !== "build";
  const total = roster(active ? Math.max(1, g.wave) : g.wave + 1).length;
  const counts = { basic: 0, runner: 0, armor: 0 };
  const types =
    g.phase === "lost"
      ? []
      : active
        ? [...g.queue, ...g.enemies.map((e) => e.type)]
        : roster(g.wave + 1);
  types.forEach((type) => counts[type]++);
  return {
    remaining,
    total,
    resolved: active ? Math.max(0, total - remaining) : 0,
    counts,
    planSize: types.length,
  };
}
export function stepGrid(g, seconds) {
  if (locked(g) || g.phase !== "wave" || !Number.isFinite(seconds)) return false;
  const dt = Math.max(0, Math.min(seconds, 0.04));
  if (!dt) return false;
  if (g.queue.length) {
    g.spawnIn -= dt;
    if (g.spawnIn <= 0) {
      const type = g.queue.shift(),
        base = ENEMIES[type],
        max = base.hp * (1 + (g.wave - 1) * 0.17);
      g.enemies.push({
        id: g.nextId++,
        type,
        ...positionAt(0),
        distance: 0,
        hp: max,
        max,
        speed: base.speed,
        freeze: 1,
        frozen: 0,
        flash: 0,
      });
      g.spawnIn = 0.82;
    }
  }
  for (const enemy of g.enemies) {
    if (enemy.hp <= 0) continue;
    enemy.frozen = Math.max(0, enemy.frozen - dt);
    if (!enemy.frozen) enemy.freeze = 1;
    enemy.flash = Math.max(0, enemy.flash - dt);
    enemy.distance += enemy.speed * enemy.freeze * dt;
    Object.assign(enemy, positionAt(enemy.distance));
    if (enemy.distance >= PATH_LENGTH) {
      enemy.hp = 0;
      g.core = Math.max(0, g.core - ENEMIES[enemy.type].drain);
      g.message = "Ein Gegner hat den Kern erreicht. Energie −" + ENEMIES[enemy.type].drain + ".";
      if (g.core === 0) {
        g.phase = "lost";
        g.finished++;
        g.message =
          "Der Kern ist ausgefallen. Du hast Welle " +
          g.wave +
          " erreicht; starte neu für eine weitere Runde.";
        g.enemies = g.enemies.filter((e) => e.hp > 0);
        g.pulses = [];
        return true;
      }
    }
  }
  for (const tower of g.towers) {
    tower.wait = Math.max(0, tower.wait - dt);
    if (tower.wait > 0) continue;
    const spec = TOWERS[tower.type],
      x = (tower.x + 0.5) * TILE,
      y = (tower.y + 0.5) * TILE;
    let target = null;
    for (const enemy of g.enemies) {
      if (
        enemy.hp > 0 &&
        Math.hypot(enemy.x - x, enemy.y - y) <= spec.radius &&
        (!target || enemy.distance > target.distance)
      )
        target = enemy;
    }
    if (!target) continue;
    tower.angle = Math.atan2(target.y - y, target.x - x);
    tower.wait = spec.interval;
    g.pulses.push({ id: g.nextId++, type: tower.type, x, y, target: target.id });
  }
  const byId = new Map(g.enemies.map((e) => [e.id, e]));
  g.pulses = g.pulses.filter((p) => {
    const e = byId.get(p.target),
      spec = TOWERS[p.type];
    if (!e || e.hp <= 0) return false;
    const dx = e.x - p.x,
      dy = e.y - p.y,
      d = Math.hypot(dx, dy),
      delta = spec.travel * dt;
    if (d <= delta + 9) {
      e.hp -= spec.power;
      e.flash = 0.09;
      if (spec.freeze) {
        e.freeze = Math.min(e.freeze, spec.freeze);
        e.frozen = Math.max(e.frozen, spec.freezeTime);
      }
      if (e.hp <= 0) g.credits += ENEMIES[e.type].reward;
      return false;
    }
    p.x += (dx * delta) / d;
    p.y += (dy * delta) / d;
    return true;
  });
  g.enemies = g.enemies.filter((e) => e.hp > 0);
  if (!g.queue.length && !g.enemies.length) {
    g.phase = "build";
    g.completed = g.wave;
    g.best = Math.max(g.best, g.completed);
    g.credits += 55 + g.wave * 12;
    g.pulses = [];
    g.message =
      "Welle " + g.wave + " überstanden. Bonus gutgeschrieben; baue für die nächste Welle.";
  }
  return true;
}
