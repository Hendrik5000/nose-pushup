// Web marketplace-compact.css uses OKLCH relative to the primary colour.
function rgb(L: number, C: number, H: number) {
  const a = C * Math.cos((H * Math.PI) / 180),
    b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return (
    "#" +
    [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ]
      .map((x) => {
        const v = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
        return Math.round(255 * Math.min(1, Math.max(0, v)))
          .toString(16)
          .padStart(2, "0");
      })
      .join("")
  );
}
export function marketColors(index: number, light: boolean) {
  const h = (light ? 249 : 248) + ((index * 47) % 360);
  return {
    icon: [rgb(0.6, 0.15, h), rgb(0.42, 0.16, h + 22)],
    tile: [
      rgb(0.62 * 0.26 + (light ? 1 : 0.2046) * 0.74, (light ? 0.12 : 0.062) * 0.26, h),
      light ? "#ffffff" : "#171717",
    ],
  };
}
