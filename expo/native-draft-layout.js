// Web tool-field: 48px minimum, 14px radius, 10px vertical padding.
// Native text expands to a bounded multiline height, never forces a tall empty field.
export function draftFieldHeight(contentHeight, scale = 1) {
  const fontScale = Number.isFinite(scale) && scale > 0 ? Math.min(3, scale) : 1;
  const min = Math.max(48, Math.ceil(24 * fontScale + 20));
  const max = Math.max(min, Math.ceil(180 * fontScale));
  const size = Number.isFinite(contentHeight) ? Math.ceil(contentHeight) : min;
  return Math.min(max, Math.max(min, size));
}
export function draftRemaining(value, max) {
  const left = max - value.length;
  if (left > Math.min(200, max * 0.2)) return null;
  return left > 0
    ? "Noch " + left.toLocaleString("de-DE") + " Zeichen"
    : "Mehr passt hier nicht hinein.";
}
