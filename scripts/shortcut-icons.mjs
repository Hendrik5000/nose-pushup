/**
 * Draws the pictures of the app shortcuts on the Android home screen: one family with the
 * Alo sign, a glowing shape on night blue, each area in its own colours.
 *
 *   node scripts/shortcut-icons.mjs [folder]
 *
 * Writes <id>.png (192 px, rounded) and <id>-mask.png (384 px, edge to edge: the launcher
 * cuts its own shape out of it, so everything that matters stays inside the inner circle).
 */
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

/** near, far: the two ends of the light; glow: what it throws on the ground. */
const ICONS = {
  training: {
    near: "#ffd36b",
    far: "#ff6a3d",
    glow: "#ff8a3d",
    draw: `<g transform="rotate(-38 256 256)">
      <rect x="150" y="238" width="212" height="36" rx="18" fill="url(#deep)"/>
      <rect x="96" y="206" width="38" height="100" rx="19" fill="url(#deep)"/>
      <rect x="378" y="206" width="38" height="100" rx="19" fill="url(#deep)"/>
      <rect x="124" y="166" width="62" height="180" rx="30" fill="url(#light)"/>
      <rect x="326" y="166" width="62" height="180" rx="30" fill="url(#light)"/>
      <rect x="136" y="184" width="14" height="84" rx="7" fill="#fff" opacity=".55"/>
      <rect x="338" y="184" width="14" height="84" rx="7" fill="#fff" opacity=".55"/>
    </g>`,
    spark: [196, 128, 30],
  },
  nexus: {
    near: "#8ff0ff",
    far: "#3b7bff",
    glow: "#3f9bff",
    draw: `<path d="M262 176h86a56 56 0 0 1 56 56v52a56 56 0 0 1-38 53v37a10 10 0 0 1-17 7l-44-41h-43a56 56 0 0 1-56-56v-52a56 56 0 0 1 56-56Z" fill="url(#deep)"/>
      <path d="M166 124h132a62 62 0 0 1 62 62v58a62 62 0 0 1-62 62h-72l-54 48a11 11 0 0 1-18-8v-41a62 62 0 0 1-50-61v-58a62 62 0 0 1 62-62Z" fill="url(#light)"/>
      <g fill="#0b1a3d"><circle cx="172" cy="215" r="17"/><circle cx="232" cy="215" r="17"/><circle cx="292" cy="215" r="17"/></g>
      <path d="M140 160c8-10 18-15 32-15h84" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" opacity=".6"/>`,
    spark: [388, 146, 28],
  },
  games: {
    near: "#ff9be8",
    far: "#7a4dff",
    glow: "#a24dff",
    draw: `<path d="M184 168h144c44 0 70 28 78 72l14 76c6 34-14 58-42 58-21 0-35-11-48-30l-20-29H202l-20 29c-13 19-27 30-48 30-28 0-48-24-42-58l14-76c8-44 34-72 78-72Z" fill="url(#light)"/>
      <path d="M103 268l-11 48c-6 34 14 58 42 58 21 0 35-11 48-30l20-29h108l20 29c13 19 27 30 48 30 28 0 48-24 42-58l-11-48c-8 42-30 54-60 50l-40-5H203l-40 5c-30 4-52-8-60-50Z" fill="url(#deep)" opacity=".75"/>
      <path d="M190 204v64M158 236h64" stroke="#1b0d3f" stroke-width="24" stroke-linecap="round"/>
      <g fill="#1b0d3f"><circle cx="344" cy="214" r="15"/><circle cx="344" cy="262" r="15"/><circle cx="319" cy="238" r="15"/><circle cx="369" cy="238" r="15"/></g>
      <path d="M140 200c10-10 24-15 42-15h148" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round" opacity=".55"/>`,
    spark: [256, 124, 26],
  },
  health: {
    near: "#ffa3b8",
    far: "#ff2f6b",
    glow: "#ff3d74",
    draw: `<path d="M256 396C150 330 98 276 98 210c0-48 36-84 82-84 32 0 60 17 76 45 16-28 44-45 76-45 46 0 82 36 82 84 0 66-52 120-158 186Z" fill="url(#light)"/>
      <path d="M256 396C150 330 98 276 98 210c14 62 70 104 158 142 88-38 144-80 158-142 0 66-52 120-158 186Z" fill="url(#deep)" opacity=".7"/>
      <path d="M118 252h66l26-50 40 100 32-66 14 16h98" fill="none" stroke="#fff" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M130 186c6-18 20-30 40-33" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" opacity=".7"/>`,
    spark: [390, 130, 26],
  },
  mira: {
    near: "#9af5ff",
    far: "#5a6bff",
    glow: "#5a8bff",
    draw: `<path d="M236 150h40c78 0 124 46 124 118s-46 116-124 116h-40c-78 0-124-44-124-116s46-118 124-118Z" fill="url(#light)"/>
      <path d="M112 262c0 74 46 122 124 122h40c78 0 124-48 124-122-12 60-56 88-124 88h-40c-68 0-112-28-124-88Z" fill="url(#deep)" opacity=".75"/>
      <rect x="156" y="208" width="200" height="116" rx="56" fill="#0a1436"/>
      <rect x="200" y="238" width="26" height="56" rx="13" fill="#c9fbff"/>
      <rect x="286" y="238" width="26" height="56" rx="13" fill="#c9fbff"/>
      <path d="M150 200c14-20 38-30 70-31" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" opacity=".7"/>`,
    spark: [384, 140, 44],
  },
  sports: {
    near: "#fff09a",
    far: "#ffae1f",
    glow: "#ffb52e",
    draw: `<path d="M164 160h-34a18 18 0 0 0-18 18c0 50 26 84 74 88M348 160h34a18 18 0 0 1 18 18c0 50-26 84-74 88" fill="none" stroke="url(#deep)" stroke-width="26" stroke-linecap="round"/>
      <path d="M232 286h48v54h-48z" fill="url(#deep)"/>
      <rect x="178" y="336" width="156" height="50" rx="22" fill="url(#light)"/>
      <path d="M174 122h164a18 18 0 0 1 18 19c-4 104-40 163-100 163s-96-59-100-163a18 18 0 0 1 18-19Z" fill="url(#light)"/>
      <path d="m256 158 17 36 39 5-29 27 8 39-35-19-35 19 8-39-29-27 39-5 17-36Z" fill="#5a2c00" opacity=".85"/>
      <path d="M184 148c2 40 9 74 22 98" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" opacity=".65"/>`,
    spark: [394, 118, 24],
  },
  marketplace: {
    near: "#a8ffd9",
    far: "#12b8a6",
    glow: "#1fd1b0",
    draw: `<path d="M132 246h248v116a26 26 0 0 1-26 26H158a26 26 0 0 1-26-26V246Z" fill="url(#deep)"/>
      <path d="M288 290h48a12 12 0 0 1 12 12v86h-72v-86a12 12 0 0 1 12-12Z" fill="#04302d"/>
      <rect x="162" y="290" width="84" height="56" rx="12" fill="#d8fff2"/>
      <path d="M150 128h212a22 22 0 0 1 21 15l25 83c0 30-19 48-43 48-22 0-37-14-37-14s-15 14-36 14-36-14-36-14-15 14-36 14-36-14-36-14-15 14-37 14c-24 0-43-18-43-48l25-83a22 22 0 0 1 21-15Z" fill="url(#light)"/>
      <path d="M184 128h48l-12 132s-15 14-36 14-37-14-37-14l37-132ZM280 128h48l37 132s-16 14-37 14-36-14-36-14l-12-132Z" fill="#fff" opacity=".45"/>`,
    spark: [398, 122, 24],
  },
  browser: {
    near: "#b6e4ff",
    far: "#4a5cff",
    glow: "#5a86ff",
    draw: `<circle cx="256" cy="256" r="140" fill="url(#light)"/>
      <path d="M116 256a140 140 0 0 0 280 0c-20 60-70 92-140 92s-120-32-140-92Z" fill="url(#deep)" opacity=".7"/>
      <circle cx="256" cy="256" r="104" fill="#0a1436"/>
      <path d="m322 190-40 92-92 40 40-92 92-40Z" fill="#fff"/>
      <path d="m322 190-40 92-52-52 92-40Z" fill="#ff7d9c"/>
      <circle cx="256" cy="256" r="12" fill="#0a1436"/>
      <path d="M146 212c14-36 40-58 76-70" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" opacity=".7"/>`,
    spark: [388, 136, 26],
  },
};

const star = (x, y, r) =>
  `<path d="M${x} ${y - r}q${r * 0.16} ${r * 0.84} ${r} ${r}q${-r * 0.84} ${r * 0.16} ${-r} ${r}q${-r * 0.16} ${-r * 0.84} ${-r} ${-r}q${r * 0.84} ${-r * 0.16} ${r} ${-r}Z" fill="#e9d5ff"/>`;

/** Edge to edge the drawing is a little smaller, so no launcher shape cuts into it. */
const picture = ({ near, far, glow, draw, spark }, round) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${round ? 192 : 384}">
  <defs>
    <linearGradient id="light" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${near}"/><stop offset="1" stop-color="${far}"/>
    </linearGradient>
    <linearGradient id="deep" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${far}"/><stop offset="1" stop-color="color-mix(in srgb, ${far} 45%, #0a0f2a)"/>
    </linearGradient>
    <radialGradient id="night" cx=".5" cy=".42" r=".75">
      <stop offset="0" stop-color="color-mix(in srgb, ${glow} 34%, #0a1130)"/>
      <stop offset=".6" stop-color="color-mix(in srgb, ${glow} 10%, #080d22)"/>
      <stop offset="1" stop-color="#050817"/>
    </radialGradient>
    <filter id="shine" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="26"/>
    </filter>
    <clipPath id="edge"><rect width="512" height="512" rx="${round ? 124 : 0}"/></clipPath>
  </defs>
  <g clip-path="url(#edge)">
    <rect width="512" height="512" fill="url(#night)"/>
    <g transform="translate(256 256) scale(${round ? 1.12 : 1}) translate(-256 -256)">
      <g filter="url(#shine)" opacity=".5">${draw}</g>
      ${draw}
      ${star(...spark)}
    </g>
  </g>
</svg>`;

const folder = process.argv[2] ?? new URL("../public/shortcut-icons", import.meta.url).pathname;
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch();
for (const [id, icon] of Object.entries(ICONS))
  for (const [name, size, round] of [
    [id, 192, true],
    [`${id}-mask`, 384, false],
  ]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<style>body{margin:0}svg{display:block}</style>${picture(icon, round)}`);
    await page.screenshot({ path: `${folder}/${name}.png`, omitBackground: true });
    await page.close();
  }
await browser.close();
