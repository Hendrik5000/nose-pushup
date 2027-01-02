// Native supports the same default Glacier accent as Web, but not yet custom account themes.
export const NATIVE_WEB_DEFAULT_ACCENT = "#9bddff";
export const NATIVE_APP_WEB_IDS = {
  Mira: "mira",
  Laufen: "run",
  Calisthenics: "calisthenics",
  Coach: "coach",
  Wettkampf: "battle",
  "Battle-Liga": "battle-league",
  Saison: "season",
  "Alo Sports": "sport",
  "GTA VI Hub": "gta6",

  Nexus: "nexus",
  Postfach: "postfach",
  "Alo News": "news",
  Training: "training",
  Health: "health",
  Übungen: "exercises",
  Programme: "programs",
  Rangliste: "leaderboard",
  Clubs: "clubs",
  Spiele: "games",
  Dashboard: "dashboard",
  Werkzeuge: "tools",
  Wecker: "alarm",
  Marketplace: "marketplace",
  Einstellungen: "settings",
} as const;

// Exact current projection of Web aloAppTurn (checked against the Web source in tests).
const webTurns: Record<(typeof NATIVE_APP_WEB_IDS)[keyof typeof NATIVE_APP_WEB_IDS], number> = {
  mira: 0,
  run: 186,
  calisthenics: 195,
  coach: 204,
  battle: 95,
  "battle-league": 104,
  season: 122,
  sport: 140,
  gta6: 73,

  nexus: 9,
  postfach: 18,
  news: 72,
  training: 150,
  health: 159,
  exercises: 168,
  programs: 177,
  leaderboard: 113,
  clubs: 131,
  games: 55,
  dashboard: -75,
  tools: -66,
  alarm: -57,
  marketplace: -39,
  settings: -30,
};

export function nativeAppTurn(id: string): number | null {
  if (!Object.hasOwn(NATIVE_APP_WEB_IDS, id)) return null;
  return webTurns[NATIVE_APP_WEB_IDS[id as keyof typeof NATIVE_APP_WEB_IDS]];
}

function accentOklch(hex: string) {
  const [red, green, blue] = hex
    .slice(1)
    .match(/.{2}/g)!
    .map((channel) => {
      const value = Number.parseInt(channel, 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
  const [l, m, s] = [
    0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue,
    0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue,
    0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue,
  ].map(Math.cbrt);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const b = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    lightness: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    chroma: Math.hypot(a, b),
    hue: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360,
  };
}
const accent = accentOklch(NATIVE_WEB_DEFAULT_ACCENT);

// Convert the site's OKLCH tile stops to native sRGB.
function color(l: number, c: number, h: number) {
  const a = c * Math.cos((h * Math.PI) / 180),
    b = c * Math.sin((h * Math.PI) / 180);
  const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3,
    y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3,
    z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return (
    "#" +
    [
      4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
      -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
      -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
    ]
      .map((v) =>
        Math.round(
          255 *
            Math.max(0, Math.min(1, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)),
        )
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
export function nativeAppIconStops(id: string, light: boolean): [string, string] | null {
  const turn = nativeAppTurn(id);
  if (turn === null) return null;
  const hue = accent.hue + turn;
  if (id === "Mira")
    return light
      ? [color(0.97, 0.03, hue), color(0.87, 0.08, hue + 40)]
      : [color(0.36, 0.06, hue), color(0.24, 0.07, hue + 40)];
  return [color(0.68, 0.15, hue), color(0.51, 0.17, hue + 14)];
}

// Web mira-mark.css uses the same primary hue/chroma, with mode-dependent contrast.
export function nativeMiraMarkStops(light: boolean): [string, string, string] {
  const l = light ? 0.54 : 0.83;
  const c = accent.chroma * (light ? 1.5 : 1.15);
  return [-45, 0, 65].map((turn) => color(l, c, accent.hue + turn)) as [string, string, string];
}

export function settingsStops(turn: number, light: boolean) {
  const h = accent.hue + turn;
  return {
    background: [
      color(light ? 0.92 : 0.3, Math.min(accent.chroma, light ? 0.07 : 0.075), h),
      color(light ? 0.84 : 0.4, Math.min(accent.chroma, 0.11), h + 35),
    ],
    ink: color(light ? 0.35 : 0.94, Math.min(accent.chroma, light ? 0.1 : 0.05), h),
  };
}

// The identical default Web Glacier exercise-tone.css OKLCH formula in native sRGB.
export function nativeExerciseStops(turn: number, light: boolean) {
  const h = accent.hue + turn;
  return {
    background: [
      color(light ? 0.91 : 0.3, Math.min(accent.chroma, 0.075), h),
      color(light ? 0.83 : 0.4, Math.min(accent.chroma, 0.115), h + 40),
    ] as [string, string],
    ink: color(light ? 0.36 : 0.93, Math.min(accent.chroma, light ? 0.1 : 0.05), h),
  };
}

// Project the existing Web tool shelf and detail colours for default Glacier.
export function nativeToolColors(turn: number, light: boolean) {
  const h = accent.hue + turn;
  return {
    icon: [color(0.68, 0.15, h), color(0.51, 0.17, h + 14)] as [string, string],
    tile: color(light ? 0.95 : 0.25, Math.min(accent.chroma, light ? 0.045 : 0.06), h),
    soft: color(light ? 0.94 : 0.3, Math.min(accent.chroma, light ? 0.06 : 0.08), h),
    result: [
      color(light ? 0.94 : 0.3, Math.min(accent.chroma, light ? 0.06 : 0.08), h),
      color(light ? 0.96 : 0.24, Math.min(accent.chroma, light ? 0.04 : 0.06), h + 55),
    ] as [string, string],
    ink: color(light ? 0.5 : 0.8, Math.min(accent.chroma, light ? 0.17 : 0.13), h),
  };
}

// Medal colours are the explicit Web tool-rank data-level OKLCH values.
export function nativeStrengthMedalColor(level: number, light: boolean) {
  const values = light
    ? [
        [0.52, 0.11, 50],
        [0.52, 0.03, 250],
        [0.55, 0.12, 85],
        [0.52, 0.09, 195],
        [0.5, 0.18, 300],
      ]
    : [
        [0.74, 0.11, 55],
        [0.85, 0.02, 250],
        [0.84, 0.15, 90],
        [0.86, 0.09, 195],
        [0.8, 0.14, 300],
      ];
  const value = values[level - 1];
  return value ? color(value[0], value[1], value[2]) : light ? "#585858" : "#bbb";
}

// Countdown cards use the exact default-Glacier Web tools.css stops.
export function nativeCountdownStops(index: number, light: boolean): [string, string] {
  const hue = accent.hue + [0, 70, 140, -70][index % 4];
  return [
    color(light ? 0.91 : 0.34, Math.min(accent.chroma, light ? 0.08 : 0.1), hue),
    color(light ? 0.96 : 0.23, Math.min(accent.chroma, light ? 0.04 : 0.06), hue + 60),
  ];
}

// Web alo-alive.ts area mapping + alo-alive.css near/far gradients for default Glacier.
// Use actual page, not the active pinned Dock tile: non-pinned exercise pages
// keep their Training colour even when the Library tab is highlighted.
export function nativeDockAreaTurn(page: string) {
  if (["Nexus", "Chat", "Postfach", "Clubs"].includes(page)) return 45;
  if (["Training", "Übungen", "Programme", "Calisthenics", "Workout", "Laufen"].includes(page))
    return -160;
  if (page === "Health") return -70;
  if (["Wettkampf", "Battle-Liga", "Rangliste", "Saison", "Spiele"].includes(page)) return 95;
  return 0;
}
export function nativeDockStops(page: string, light: boolean): [string, string] {
  const h = accent.hue + nativeDockAreaTurn(page);
  return [
    color(light ? 0.9 : 0.33, Math.min(accent.chroma, light ? 0.085 : 0.1), h),
    color(light ? 0.93 : 0.27, Math.min(accent.chroma, light ? 0.06 : 0.09), h + 55),
  ];
}

// The Web today-plan.css ink uses the same Training area hue and primary c.
export function nativeTrainingPlanInk(light: boolean) {
  return color(
    light ? 0.3 : 0.95,
    Math.min(accent.chroma, light ? 0.09 : 0.045),
    accent.hue + nativeDockAreaTurn("Training"),
  );
}

// The Web profile progress fill uses the actual primary lightness/chroma, +55° for the far stop.
export function nativeProfileProgressStops(): [string, string] {
  return [NATIVE_WEB_DEFAULT_ACCENT, color(accent.lightness, accent.chroma, accent.hue + 55)];
}

export function nativeWheelColor(index: number, light: boolean, won: boolean) {
  return color(
    light ? (won ? 0.78 : 0.87) : won ? 0.52 : 0.4,
    won ? Math.max(accent.chroma, 0.03) : Math.max(accent.chroma * 0.6, 0.02),
    accent.hue + index * 45,
  );
}
