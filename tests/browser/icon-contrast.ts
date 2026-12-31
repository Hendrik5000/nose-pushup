/**
 * Self-contained browser evaluator: Playwright serializes this function into the
 * page, so all pixel math also lives here. Samples allow the exact same
 * implementation to be checked against the previous formula without a browser.
 */
export async function inspectIconScreenshot(
  input: { picture: string } | { samples: number[][] },
): Promise<{ findings: string[]; sampleContrasts: number[] }> {
  const channel = Array.from({ length: 256 }, (_, part) => {
    const value = part / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });

  function luminance(color: number) {
    return (
      0.2126 * channel[(color >>> 16) & 255] +
      0.7152 * channel[(color >>> 8) & 255] +
      0.0722 * channel[color & 255]
    );
  }

  function contrastOf(pixels: ArrayLike<number>) {
    if (!pixels.length || pixels.length % 4) throw Error("Invalid icon pixel buffer");
    const colors = new Map<number, number>();
    for (let index = 0; index < pixels.length; index += 4) {
      // As before: compare RGB, ignore alpha, retain first-seen color ordering.
      const color = (pixels[index] << 16) | (pixels[index + 1] << 8) | pixels[index + 2];
      colors.set(color, (colors.get(color) ?? 0) + 1);
    }
    let background = 0;
    let count = -1;
    // The old stable frequency sort used the first color encountered on ties.
    for (const [color, n] of colors) {
      if (n > count) {
        background = color;
        count = n;
      }
    }
    const ground = luminance(background);
    let clearest = 0;
    for (const color of colors.keys()) {
      const ink = luminance(color);
      clearest = Math.max(
        clearest,
        (Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05),
      );
    }
    return clearest;
  }

  if ("samples" in input) return { findings: [], sampleContrasts: input.samples.map(contrastOf) };

  const image = new Image();
  image.src = `data:image/png;base64,${input.picture}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const paint = canvas.getContext("2d")!;
  paint.drawImage(image, 0, 0);
  const clearest = new Map<Element, number>();
  for (const icon of document.querySelectorAll("a svg, button:not(:disabled) svg")) {
    const { left, top, right, bottom, width, height } = icon.getBoundingClientRect();
    const control = icon.closest("a, button")!;
    const inView = left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight;
    const drawn = document.elementFromPoint(left + width / 2, top + height / 2);
    if (!inView || width < 8 || !control.contains(drawn)) continue;
    const pixels = paint.getImageData(left, top, width, height).data;
    clearest.set(control, Math.max(clearest.get(control) ?? 0, contrastOf(pixels)));
  }
  return {
    findings: [...clearest].flatMap(([control, contrast]) =>
      contrast < 3
        ? [
            `icon ${contrast.toFixed(1)}: ${control.getAttribute("aria-label") ?? control.textContent}`,
          ]
        : [],
    ),
    sampleContrasts: [],
  };
}
