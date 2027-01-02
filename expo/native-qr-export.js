const minSize = 29,
  maxSize = 185,
  quiet = 4;
export function validQrMask(size, mask) {
  if (
    !Number.isInteger(size) ||
    size < minSize ||
    size > maxSize ||
    (size - minSize) % 4 !== 0 ||
    typeof mask !== "string" ||
    mask.length !== size * size ||
    /[^01]/.test(mask) ||
    !mask.includes("1")
  )
    return false;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      if (
        (x < quiet || y < quiet || x >= size - quiet || y >= size - quiet) &&
        mask[y * size + x] !== "0"
      )
        return false;
  return true;
}
export function qrExportMask(matrix) {
  const size = matrix.getWidth();
  if (!Number.isInteger(size) || size < minSize || size > maxSize || matrix.getHeight() !== size)
    throw Error("Ungültiges QR-Raster.");
  let mask = "";
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) mask += matrix.get(x, y) ? "1" : "0";
  if (!validQrMask(size, mask)) throw Error("Ungültiges QR-Raster.");
  return { size, mask };
}
export async function exportQrDocument({ bridge, token, result, current }) {
  if (!current() || !validQrMask(result?.size, result?.mask)) return "failed";
  try {
    if ((await bridge.armImage(token)) !== true || !current()) return "failed";
    const receipt = await bridge.exportQrImage(token, result.size, result.mask);
    if (!current()) return "failed";
    if (receipt === null) return "cancelled";
    return receipt?.width === 512 && receipt?.height === 512 && receipt?.format === "png"
      ? "saved"
      : "failed";
  } catch {
    return "failed";
  } finally {
    try {
      await bridge.disarmImage(token);
    } catch {}
  }
}
