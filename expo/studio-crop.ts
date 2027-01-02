export function cropTo(ratio: number, width: number, height: number) {
  if (!ratio) return [0, 0, width, height];
  const w = Math.max(1, Math.min(width, Math.round(height * ratio)));
  const h = Math.max(1, Math.min(height, Math.round(width / ratio)));
  return [Math.floor((width - w) / 2), Math.floor((height - h) / 2), w, h];
}
