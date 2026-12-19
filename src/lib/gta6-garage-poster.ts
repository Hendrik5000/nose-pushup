export type GaragePosterVehicle = { id: string; name: string; className: string };
export type GaragePoster = { image: Blob; count: number; fallbackCount: number };
const PALETTES = [
  ["#152e45", "#38d5e0"],
  ["#382141", "#fb80c0"],
  ["#333040", "#ffae6f"],
  ["#1e2c36", "#a9c8ff"],
] as const;

export function garagePosterLayout(count: number) {
  if (!Number.isSafeInteger(count) || count < 1 || count > 100) {
    throw new Error("Das Poster braucht mindestens ein und höchstens 100 Fahrzeuge.");
  }
  const columns = count === 1 ? 1 : count <= 4 ? 2 : count <= 12 ? 3 : 4;
  const rows = Math.ceil(count / columns);
  const width = count === 1 ? 1160 : count > 24 ? 1280 : 1600;
  const inset = count > 24 ? 54 : 64;
  const gap = count > 24 ? 16 : 24;
  const top = 228;
  const tileWidth = (width - 2 * inset - (columns - 1) * gap) / columns;
  const tileHeight = count > 24 ? 152 : Math.min(445, Math.round(tileWidth * 0.68 + 78));
  const height = top + rows * tileHeight + (rows - 1) * gap + 86;
  return { columns, rows, width, height, inset, gap, top, tileWidth, tileHeight };
}

function cover(
  ctx: CanvasRenderingContext2D,
  bitmap: ImageBitmap,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const scale = Math.max(w / bitmap.width, h / bitmap.height);
  const sw = w / scale,
    sh = h / scale;
  ctx.drawImage(bitmap, (bitmap.width - sw) / 2, (bitmap.height - sh) / 2, sw, sh, x, y, w, h);
}

function silhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  index: number,
  className: string,
  backgroundVisible: boolean,
) {
  const [base, glow] = PALETTES[index % PALETTES.length];
  const fill = ctx.createLinearGradient(x, y, x + w, y + h);
  fill.addColorStop(0, backgroundVisible ? base + "b5" : base);
  fill.addColorStop(1, backgroundVisible ? "#0b111caa" : "#0b111c");
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.save();
  ctx.translate(x + w * 0.15, y + h * 0.19);
  ctx.scale((w * 0.7) / 220, (h * 0.6) / 82);
  ctx.beginPath();
  ctx.ellipse(110, 75, 96, 7, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,.4)";
  ctx.fill();
  const profiles: Record<string, [string, string, number[]]> = {
    sport: [
      "M5 53Q23 44 58 41L82 26Q91 22 107 22H133Q147 24 164 40L189 43L208 40L211 48Q217 51 215 63H5Z",
      "M68 41L91 28H109V41ZM115 28H133Q143 29 156 41H115Z",
      [49, 171],
    ],
    touring: [
      "M13 46L34 39L52 22Q59 17 74 17H139L166 38L198 41Q209 47 209 57V64H10V53Z",
      "M41 39L59 24H95V39ZM101 24H136L155 39H101Z",
      [48, 169],
    ],
    compact: [
      "M27 48Q42 42 61 39L77 22Q83 17 96 17H144Q151 17 158 24L179 43L193 47V63H24Z",
      "M67 39L83 23H111V39ZM117 23H142L158 39H117Z",
      [62, 157],
    ],
    suv: [
      "M10 56L21 36L40 34L56 16H157L182 36L207 39L214 49V63H10Z",
      "M49 32L61 21H105V34ZM112 21H151L170 34H112Z",
      [50, 173],
    ],
    moto: [
      "M35 55L64 42L88 43L105 33L130 35L141 43L157 38L151 25L157 21L178 60L162 64L149 48L135 57L101 58L87 64H61Z",
      "M65 39L97 40L105 45H62Z",
      [63, 165],
    ],
    other: ["M12 60L39 49L84 47L143 48L204 37L198 52L177 63H38Z", "M90 47L111 36H139L154 48Z", []],
    plane: [
      "M14 57L57 53L64 36H73L80 50L120 48L132 21L141 20L139 47L194 43Q200 42 211 47L212 50L187 57L137 60L115 71H103L110 60H20Z",
      "M183 47L195 45L202 47L187 49Z",
      [],
    ],
  };
  const profile = /motorrad/i.test(className)
    ? "moto"
    : /flug/i.test(className)
      ? "plane"
      : /boot/i.test(className)
        ? "other"
        : /suv|gelände/i.test(className)
          ? "suv"
          : /kompakt/i.test(className)
            ? "compact"
            : /limousine|muscle/i.test(className)
              ? "touring"
              : index % 2
                ? "touring"
                : "sport";
  const [body, glass, wheels] = profiles[profile];
  const paint = ctx.createLinearGradient(0, 20, 0, 65);
  paint.addColorStop(0, "#e0f3ff");
  paint.addColorStop(0.38, glow);
  paint.addColorStop(1, base);
  ctx.fillStyle = paint;
  ctx.fill(new Path2D(body));
  ctx.fillStyle = "#182634";
  ctx.fill(new Path2D(glass));
  for (const wheel of wheels) {
    ctx.beginPath();
    ctx.arc(wheel, 64, 13, 0, 2 * Math.PI);
    ctx.fillStyle = "#080d19";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(wheel, 64, 6, 0, 2 * Math.PI);
    ctx.fillStyle = "#9daec0";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(wheel, 64, 2, 0, 2 * Math.PI);
    ctx.fillStyle = "#35455b";
    ctx.fill();
  }
  ctx.restore();
}

function fit(ctx: CanvasRenderingContext2D, value: string, max: number) {
  const safe = Array.from(value, (character) => {
    const code = character.codePointAt(0) ?? 0;
    return code < 32 ||
      (code >= 127 && code <= 159) ||
      (code >= 0x202a && code <= 0x202e) ||
      (code >= 0x2066 && code <= 0x2069)
      ? " "
      : character;
  })
    .join("")
    .trim()
    .slice(0, 150);
  if (ctx.measureText(safe).width <= max) return safe;
  const pieces = Array.from(safe);
  while (pieces.length && ctx.measureText(pieces.join("") + "…").width > max) pieces.pop();
  return pieces.join("") + "…";
}

export async function renderGaragePoster(
  vehicles: readonly GaragePosterVehicle[],
  getPhoto: (id: string) => Promise<Blob | undefined>,
  background?: Blob,
): Promise<GaragePoster> {
  const l = garagePosterLayout(vehicles.length);
  const canvas = document.createElement("canvas");
  canvas.width = l.width;
  canvas.height = l.height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Auf diesem Gerät lässt sich kein Poster erstellen.");

  const base = ctx.createLinearGradient(0, 0, l.width, l.height);
  base.addColorStop(0, "#181129");
  base.addColorStop(0.47, "#121c2f");
  base.addColorStop(1, "#090d15");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, l.width, l.height);
  if (background) {
    const bitmap = await createImageBitmap(background);
    try {
      cover(ctx, bitmap, 0, 0, l.width, l.height);
    } finally {
      bitmap.close();
    }
    const shade = ctx.createLinearGradient(0, 0, 0, l.height);
    shade.addColorStop(0, "rgba(7,11,20,.89)");
    shade.addColorStop(0.32, "rgba(7,11,20,.55)");
    shade.addColorStop(1, "rgba(7,11,20,.91)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, l.width, l.height);
  }
  const line = ctx.createLinearGradient(l.inset, 0, l.width - l.inset, 0);
  line.addColorStop(0, "#f597c9");
  line.addColorStop(1, "#79eced");
  ctx.fillStyle = line;
  ctx.fillRect(l.inset, 43, l.width - l.inset * 2, 4);
  ctx.font = "700 20px system-ui, sans-serif";
  ctx.fillStyle = "#a9dfe8";
  ctx.fillText("ALO  /  GTA VI HUB", l.inset, 92);
  ctx.font = "800 70px system-ui, sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.fillText("Meine Garage", l.inset - 3, 170);
  ctx.font = "500 24px system-ui, sans-serif";
  ctx.fillStyle = "#e0e9fa";
  ctx.fillText(
    `${vehicles.length} ${vehicles.length === 1 ? "Fahrzeug" : "Fahrzeuge"} · Garagenposter`,
    l.inset,
    205,
  );

  let fallbackCount = 0;
  for (const [index, vehicle] of vehicles.entries()) {
    const x = l.inset + (index % l.columns) * (l.tileWidth + l.gap);
    const y = l.top + Math.floor(index / l.columns) * (l.tileHeight + l.gap);
    const infoHeight = l.tileHeight < 170 ? 61 : 76;
    const h = l.tileHeight - infoHeight;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, l.tileWidth, l.tileHeight, 19);
    ctx.clip();
    const photo = await getPhoto(vehicle.id);
    const bitmap = photo ? await createImageBitmap(photo).catch(() => undefined) : undefined;
    if (bitmap) {
      try {
        cover(ctx, bitmap, x, y, l.tileWidth, h);
      } finally {
        bitmap.close();
      }
    } else {
      fallbackCount++;
      silhouette(ctx, x, y, l.tileWidth, h, index, vehicle.className, Boolean(background));
    }
    ctx.fillStyle = "#141d30";
    ctx.fillRect(x, y + h, l.tileWidth, infoHeight);
    ctx.fillStyle = "#fff";
    ctx.font = `700 ${infoHeight < 70 ? 18 : 25}px system-ui, sans-serif`;
    ctx.fillText(fit(ctx, vehicle.name, l.tileWidth - 36), x + 18, y + h + 28);
    ctx.fillStyle = "#abc8dc";
    ctx.font = "500 16px system-ui, sans-serif";
    ctx.fillText(fit(ctx, vehicle.className, l.tileWidth - 36), x + 18, y + h + 51);
    ctx.restore();
  }

  ctx.fillStyle = "#a6bfce";
  ctx.font = "600 16px system-ui, sans-serif";
  ctx.fillText("ALO · PERSÖNLICHE SAMMLUNG", l.inset, l.height - 32);
  const image = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("Das Garagenposter konnte nicht exportiert werden.")),
      "image/png",
    ),
  );
  return { image, count: vehicles.length, fallbackCount };
}
