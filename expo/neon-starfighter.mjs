// Native simulation for Neon Starfighter. No browser payload, network or persistent/XP records.
export const CLASSES = {
  interceptor: {
    name: "Interceptor",
    desc: "Wendig & ausgewogen",
    shield: 100,
    cooldown: 13,
  },
  valkyrie: {
    name: "Valkyrie Heavy",
    desc: "Panzerung & Wucht",
    shield: 165,
    cooldown: 17,
  },
};
export const WEAPONS = {
  blaster: {
    name: "Standard-Blaster",
    desc: "Doppelte Gold-Strahlen",
    price: 0,
  },
  scatter: { name: "Streu-Feuer", desc: "3-Wege-Spread-Array", price: 600 },
  railgun: {
    name: "Plasma-Railcore",
    desc: "Durchschlagsstrahlen mit hoher Geschwindigkeit",
    price: 1200,
  },
};
export const UPGRADES = {
  shield: { name: "Schild-Matrix", desc: "Max. Schild +25", price: 200 },
  weapon: {
    name: "Laser-Katalysator",
    desc: "Feuerrate & Schaden +",
    price: 350,
  },
  combo: { name: "Combo-Prozessor", desc: "Combo-Fenster +", price: 150 },
};
export const MISSIONS = [
  [
    "first",
    "🎯",
    "Erster Abschuss",
    "Zerstöre 1 Gegner",
    50,
    (g) => g.kills >= 1,
  ],
  [
    "kills25",
    "🎯",
    "Rettungsschwarm",
    "Zerstöre 25 Gegner",
    150,
    (g) => g.kills >= 25,
  ],
  [
    "score10k",
    "💯",
    "Zehntausend",
    "Erreiche 10.000 Punkte",
    300,
    (g) => g.score >= 10000,
  ],
  ["wave5", "🧭", "Sektor 5", "Erreiche Sektor 5", 200, (g) => g.wave >= 5],
  [
    "boss",
    "👾",
    "Kernbrecher",
    "Besiege einen Sektor-Boss",
    500,
    (g) => g.bossKills >= 1,
  ],
  [
    "combo10",
    "⚡",
    "Kettenkommando",
    "Erreiche Combo x10",
    250,
    (g) => g.maxCombo >= 10,
  ],
];
export const AVATARS = ["🌌", "🚀", "👾", "🛸", "⭐", "☄️"];
export function rank(credits) {
  return credits >= 30000
    ? "Kommandant"
    : credits >= 15000
      ? "Ass"
      : credits >= 8000
        ? "Veteran"
        : credits >= 3000
          ? "Flieger"
          : "Rekrut";
}
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const nearby = (a, b, x, y) =>
  Math.abs(a.x - b.x) < x && Math.abs(a.y - b.y) < y;
export const createSession = () => ({
  credits: 0,
  best: 0,
  pilot: "",
  avatar: "🌌",
  cls: "interceptor",
  weapon: "blaster",
  owned: { blaster: true },
  up: { shield: 1, weapon: 1, combo: 1 },
  missions: {},
});
export function purchase(session, kind, key) {
  const item = (
    kind === "weapon" ? WEAPONS : kind === "upgrade" ? UPGRADES : {}
  )[key];
  if (!item || !Object.hasOwn(kind === "weapon" ? WEAPONS : UPGRADES, key))
    return "Ungültige Auswahl";
  if (kind === "weapon") {
    if (!session.owned[key]) {
      if (session.credits < item.price)
        return "Nicht genug Credits für " + item.name;
      session.credits -= item.price;
      session.owned[key] = true;
    }
    session.weapon = key;
    return item.name + " ausgerüstet.";
  }
  const level = session.up[key];
  if (level >= 5) return "Maximale Stufe erreicht.";
  if (session.credits < item.price * level)
    return "Nicht genug Credits für " + item.name;
  session.credits -= item.price * level;
  session.up[key]++;
  return item.name + " auf Stufe " + session.up[key] + " ausgebaut.";
}
function spawn(g, random) {
  g.enemies = [];
  g.boss = null;
  if (g.wave % 5 === 0) {
    const hp = 22 + g.wave * 4;
    g.boss = { x: 0.5, y: -0.12, hp, maxHp: hp, cool: 60, t: 0 };
  } else {
    const n = Math.min(4 + g.wave, 9);
    for (let i = 0; i < n; i++)
      g.enemies.push({
        x: 0.12 + (i * 0.76) / (n - 1),
        y: 0.1 + random() * 0.16,
        v: (random() - 0.5) * 0.05,
        hp: 1 + Math.floor((g.wave - 1) / 6),
        elite: i === g.wave % 3,
        t: random() * 6,
        cool: 60 + random() * 90,
      });
  }
  g.warning = 110;
  g.status = "Sektor " + g.wave + (g.boss ? " — Boss im Anflug" : " erreicht.");
}
export function createRun(session, random = Math.random) {
  const cls = CLASSES[session.cls];
  const shield = cls.shield + (session.up.shield - 1) * 25;
  const g = {
    mode: "playing",
    paused: false,
    score: 0,
    wave: 1,
    kills: 0,
    bossKills: 0,
    combo: 0,
    maxCombo: 0,
    comboTime: 0,
    shield,
    maxShield: shield,
    emp: 0,
    stun: 0,
    triple: 0,
    cool: 0,
    coolMax: Math.max(5, cls.cooldown - (session.up.weapon - 1) * 2),
    comboMax: 200 + (session.up.combo - 1) * 45,
    ship: { x: 0.5, y: 0.84 },
    shots: [],
    hostile: [],
    enemies: [],
    powerups: [],
    particles: [],
    boss: null,
    hack: null,
    earned: 0,
    record: false,
    warning: 0,
    status: "",
    stars: Array.from({ length: 46 }, () => ({
      x: random(),
      y: random(),
      size: 0.6 + random() * 1.8,
      a: 0.2 + random() * 0.5,
      v: 0.02 + random() * 0.06,
    })),
  };
  spawn(g, random);
  return g;
}
export function aim(g, x, y) {
  if (
    g.mode !== "playing" ||
    g.paused ||
    !Number.isFinite(x) ||
    !Number.isFinite(y)
  )
    return;
  g.ship = { x: clamp(x, 0.05, 0.95), y: clamp(y, 0.18, 0.92) };
}
export function pause(g, value) {
  if (g.mode === "playing" || g.mode === "hacking") {
    g.paused = value;
    g.status = value
      ? "Pause — zum Fortsetzen Weiter wählen."
      : "Weiter geht's.";
  }
}
function rewardMissions(g, s) {
  for (const [id, , name, , reward, done] of MISSIONS)
    if (!s.missions[id] && done(g)) {
      s.missions[id] = true;
      s.credits += reward;
      g.status = name + " · +" + reward + " C";
    }
}
function burst(g, e, random, count = 8) {
  for (let i = 0; i < count && g.particles.length < 96; i++)
    g.particles.push({
      x: e.x,
      y: e.y,
      vx: (random() - 0.5) * 0.9,
      vy: (random() - 0.5) * 0.9,
      life: 28,
      color: e.elite ? "#fbbf24" : "#e879f9",
    });
}
function destroyed(g, s, e, random) {
  burst(g, e, random);
  g.kills++;
  g.combo++;
  g.comboTime = g.comboMax;
  g.maxCombo = Math.max(g.combo, g.maxCombo);
  g.score += (e.elite ? 150 : 50) * g.combo;
  g.emp = Math.min(100, g.emp + (e.elite ? 15 : 6));
  if (random() < 0.25)
    g.powerups.push({
      x: e.x,
      y: e.y,
      kind: random() < 0.4 ? "triple" : "repair",
      t: 0,
    });
  rewardMissions(g, s);
}
function destroyBoss(g, s, random) {
  burst(g, g.boss, random, 32);
  g.boss = null;
  g.bossKills++;
  g.kills++;
  g.score += 3000;
  s.credits += 200;
  rewardMissions(g, s);
}
function hack(g, random) {
  g.mode = "hacking";
  g.hack = {
    angle: 0,
    start: random() * Math.PI * 2,
    span: Math.max(0.42, 0.85 - g.wave * 0.03),
    speed: 0.05 + g.wave * 0.004,
    time: 300,
    done: false,
  };
  g.status = "Tippe, wenn die Nadel im grünen Sektor ist.";
}
export function tryHack(g, s) {
  if (g.mode !== "hacking" || g.paused || g.hack.done) return false;
  const h = g.hack,
    turn = Math.PI * 2;
  const offset = (((h.angle - h.start) % turn) + turn) % turn;
  if (offset > h.span) {
    h.speed += 0.006;
    g.status = "Daneben — die Nadel wird schneller.";
    return false;
  }
  h.done = true;
  h.time = 90;
  s.credits += 25 * g.wave;
  g.status = "Hack erfolgreich — +" + 25 * g.wave + " Credits.";
  return true;
}
export function discharge(g, s, random = Math.random) {
  if (g.mode !== "playing" || g.paused || g.emp < 100) return false;
  g.emp = 0;
  g.stun = 190;
  g.hostile = [];
  // Match Web EMP damage, without creating score/credit rewards for normal EMP kills.
  g.enemies = g.enemies.filter((e) => {
    e.hp -= 3;
    return e.hp > 0;
  });
  if (g.boss) {
    g.boss.hp -= 6;
    if (g.boss.hp <= 0) destroyBoss(g, s, random);
  }
  g.status = "EMP entladen — alle Geschosse gelöscht, Feinde gestunnt.";
  return true;
}
export function step(g, s, seconds, random = Math.random) {
  if (
    g.paused ||
    g.mode === "gameover" ||
    !Number.isFinite(seconds) ||
    seconds <= 0
  )
    return;
  const dt = Math.min(0.032, seconds),
    frames = dt * 60;
  for (const star of g.stars) {
    star.y += star.v * dt;
    if (star.y > 1) {
      star.y = 0;
      star.x = random();
    }
  }
  g.warning = Math.max(0, g.warning - frames);
  g.particles = g.particles.filter((p) => {
    p.life -= frames;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    return p.life > 0;
  });
  if (g.mode === "hacking") {
    const h = g.hack;
    h.time -= frames;
    if (!h.done) h.angle += h.speed * frames;
    if (h.time <= 0) {
      g.wave++;
      g.score += 100 * (g.wave - 1);
      g.hack = null;
      g.mode = "playing";
      spawn(g, random);
      rewardMissions(g, s);
    }
    return;
  }
  if (g.combo > 0) {
    g.comboTime -= frames;
    if (g.comboTime <= 0) g.combo = 0;
  }
  g.stun = Math.max(0, g.stun - frames);
  g.triple = Math.max(0, g.triple - frames);
  g.cool -= frames;
  const add = (offset, vx, vy, dmg, rail = false) =>
    g.shots.push({
      x: g.ship.x + offset,
      y: g.ship.y - 0.04,
      vx,
      vy,
      dmg,
      rail,
    });
  if (g.cool <= 0) {
    const damage = s.up.weapon;
    if (g.triple > 0 || s.weapon === "scatter") {
      add(-0.03, -0.28, -0.95, damage);
      add(0, 0, -1.05, damage);
      add(0.03, 0.28, -0.95, damage);
      g.cool = Math.max(6, g.coolMax - 3);
    } else if (s.weapon === "railgun") {
      add(0, 0, -1.5, damage + 1, true);
      g.cool = Math.max(4, g.coolMax - 4);
    } else {
      add(-0.02, 0, -1, damage);
      add(0.02, 0, -1, damage);
      g.cool = g.coolMax;
    }
  }
  g.shots = g.shots.filter((p) => {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    return p.y >= -0.08;
  });
  if (!g.enemies.length && !g.boss) {
    hack(g, random);
    return;
  }
  if (g.boss) {
    const b = g.boss;
    if (b.y < 0.16) b.y += 0.12 * dt;
    else b.t += dt;
    if (!g.stun) {
      b.x = 0.5 + 0.3 * Math.sin(b.t * 0.9);
      b.cool -= frames;
      if (b.cool <= 0 && b.y >= 0.16) {
        const angle = Math.atan2(g.ship.y - b.y, g.ship.x - b.x);
        g.hostile.push({
          x: b.x,
          y: b.y + 0.04,
          vx: Math.cos(angle) * 0.42,
          vy: Math.sin(angle) * 0.42,
          sphere: true,
        });
        b.cool = Math.max(38, 75 - g.wave);
      }
    }
    for (let j = g.shots.length - 1; j >= 0; j--)
      if (nearby(g.shots[j], b, 0.06, 0.06)) {
        b.hp -= g.shots[j].dmg;
        g.shots.splice(j, 1);
        if (b.hp <= 0) {
          destroyBoss(g, s, random);
          hack(g, random);
          return;
        }
      }
  }
  for (let i = g.enemies.length - 1; i >= 0; i--) {
    const e = g.enemies[i];
    if (!g.stun) {
      e.x += e.v * dt;
      if (e.x < 0.06 || e.x > 0.94) e.v *= -1;
      e.y += 0.028 * dt;
      e.t += dt * 3;
      e.cool -= frames;
      if (e.cool <= 0) {
        g.hostile.push({ x: e.x, y: e.y + 0.03, vx: 0, vy: 0.5 });
        e.cool = 60 + random() * 90;
      }
      // Offscreen enemies are recycled rather than leaving an unwinnable sector.
      if (e.y > 1.05) e.y = 0.1;
    }
    for (let j = g.shots.length - 1; j >= 0; j--) {
      const p = g.shots[j];
      if (!nearby(p, e, 0.04, 0.05)) continue;
      if (!p.rail) g.shots.splice(j, 1);
      e.hp -= p.dmg;
      if (e.hp <= 0) {
        destroyed(g, s, e, random);
        g.enemies.splice(i, 1);
        break;
      }
    }
  }
  for (let i = g.hostile.length - 1; i >= 0; i--) {
    const p = g.hostile[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.y > 1.05 || p.x < -0.05 || p.x > 1.05) {
      g.hostile.splice(i, 1);
      continue;
    }
    if (nearby(p, g.ship, 0.03, 0.045)) {
      g.hostile.splice(i, 1);
      g.shield = Math.max(0, g.shield - (p.sphere ? 16 : 10));
      g.combo = 0;
      g.status = "Treffer — Schild sinkt.";
      if (!g.shield) {
        g.mode = "gameover";
        g.earned = Math.floor(g.score / 10);
        s.credits += g.earned;
        g.record = g.score > s.best;
        s.best = Math.max(s.best, g.score);
        return;
      }
    }
  }
  for (let i = g.powerups.length - 1; i >= 0; i--) {
    const p = g.powerups[i];
    p.y += 0.22 * dt;
    p.t += dt * 2;
    if (p.y > 1.05) {
      g.powerups.splice(i, 1);
      continue;
    }
    if (nearby(p, g.ship, 0.05, 0.06)) {
      if (p.kind === "triple") {
        g.triple = 420;
        g.status = "3x-Feuer für kurze Zeit!";
      } else {
        g.shield = Math.min(g.maxShield, g.shield + 26);
        g.status = "Schild repariert.";
      }
      g.powerups.splice(i, 1);
    }
  }
}
export function advice(g, s) {
  if (g?.mode === "playing" && g.boss)
    return "Boss im Anflug — weiche den Plasma-Kugeln seitlich aus.";
  if (g?.shield < g?.maxShield * 0.35)
    return "Schild kritisch — sammle grüne Reparatur-Würfel.";
  if (g?.emp >= 100) return "EMP voll geladen — tippe die violette Leiste.";
  if (s.credits >= 600 && !s.owned.scatter)
    return "600 Credits reichen für das Streu-Feuer-Array.";
  if (s.up.shield < 3 && s.credits >= 200 * s.up.shield)
    return "Investiere in die Schild-Matrix — Überleben schlägt Feuerkraft.";
  return "Halte die Mitte des Feldes und sammle Powerups zwischen den Wellen.";
}
