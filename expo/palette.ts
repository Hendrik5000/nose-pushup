// Named pairs from alo-mobile-shell.css and alo-horizon.css. Retain the existing
// night styles for screens that have already been ported.
export const morning = {
  sky: ["#ffffff", "#e3edfb", "#ffe9d3"],
  disc: "#fff6df",
  light: "#edbe81",
  far: "#b9cdea",
  mid: "#93b0dc",
  near: "#6f92c9",
  ground: "#dfe9f7",
  fade: ["#ffffff00", "#ffffffff"],
};
export const night = {
  sky: ["#000", "#0a1626", "#17304c"],
  disc: "#f4faff",
  light: "#bedfff",
  far: "#24405f",
  mid: "#152c48",
  near: "#0b1b30",
  ground: "#03070d",
  fade: ["#00000000", "#000000ff"],
};
function pairs(groups: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(groups).flatMap(([light, values]) => values.split(" ").map((v) => [v, light])),
  );
}
const ink = pairs({
  "#161616": "white #fff #ffffff #fafafa #f8f8f8 #eee #edfaff",
  "#36393e": "#ddd #ccc #d1d7de #e5efff #c8c8c8 #c2c2c2 #c4c6cc",
  "#585858": "#bbb #aaa #acacac #949494 #b9b9b9 #bababa #babec4 #bac0ca #c1c4cb #bcbec4",
  "#074f86": "#badcff #badfff #bedfff #bbdcff #b9daff #b8daff #aed9ff #c1dfff #338ced",
  "#00624d": "#00a888 #59cfa8 #c7efab",
  "#933b06": "#f29a58 #ffbf68",
  "#a12623": "#ff6969 #ff9898",
});
const surfaces = pairs({
  "#ffffff": "#000 #080809 #111 #111214 #10131a #121519",
  "#f1f1f1":
    "#181818 #191919 #18181b #18191c #19191b #191a1c #191a1e #191a20 #1a1b20 #161616 #202023 #202124 #222222",
  "#e6e6e6":
    "#242424 #282828 #242529 #252525 #282930 #303030 #333 #343438 #383838 #393939 #474747 #1e2025 #1d2228 #20252c",
  "#deedfa":
    "#203448 #20354a #223d58 #234360 #263748 #264260 #294765 #314765 #334963 #344451 #1b3248",
  "#c9e6ff": "#315678 #233d4a #093954",
  "#e9f4ff": "#19242e #182634 #192b3c #263443 #0b1c28",
  "#ede8ff": "#30294d #1c192b",
  "#ffefd5": "#423317 #241f13",
  "#dcf3ec": "#193b37 #183d42 #142229 #233d3a #263b26",
  "#ffe3e3": "#462b2c",
  "#ffffffb8": "#000a #000b",
  "#d6eafaee": "#264260cc",
  "#161616": "white",
  "#ededed": "#fafafa",
});
export function foreground(value: string) {
  return ink[value] ?? value;
}
export function surface(value: string) {
  if (typeof value !== "string") return value;
  if (/^#ffffff[\da-f]{2}$/i.test(value)) return "#000000" + value.slice(-2);
  return surfaces[value] ?? value;
}
export function lightStyle(style: unknown): unknown {
  if (Array.isArray(style)) return style.map(lightStyle);
  if (!style || typeof style !== "object") return style;
  const source = style as Record<string, unknown>;
  let copy = source;
  for (const key of [
    "color",
    "backgroundColor",
    "borderColor",
    "borderBottomColor",
    "borderTopColor",
    "borderLeftColor",
    "borderRightColor",
    "textDecorationColor",
  ]) {
    const v = source[key];
    if (typeof v !== "string") continue;
    const next = key === "color" || key === "textDecorationColor" ? foreground(v) : surface(v);
    if (next !== v) {
      if (copy === source) copy = { ...source };
      copy[key] = next;
    }
  }
  return copy;
}
