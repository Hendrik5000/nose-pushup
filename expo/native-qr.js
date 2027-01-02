import { QRCodeWriter, BarcodeFormat, EncodeHintType, ZXingStringEncoding } from "@zxing/library";

export const QR_BYTE_LIMIT = 1200;
export function qrUtf8(text) {
  if (typeof text !== "string" || text.length > QR_BYTE_LIMIT || !text.trim())
    throw Error("1 bis 1200 Bytes Text eingeben.");
  const result = [];
  for (const char of text) {
    const n = char.codePointAt(0);
    if (n >= 0xd800 && n <= 0xdfff) throw Error("Ungültiges Unicode-Zeichen.");
    if (n <= 0x7f) result.push(n);
    else if (n <= 0x7ff) result.push(0xc0 | (n >> 6), 0x80 | (n & 0x3f));
    else if (n <= 0xffff)
      result.push(0xe0 | (n >> 12), 0x80 | ((n >> 6) & 0x3f), 0x80 | (n & 0x3f));
    else
      result.push(
        0xf0 | (n >> 18),
        0x80 | ((n >> 12) & 0x3f),
        0x80 | ((n >> 6) & 0x3f),
        0x80 | (n & 0x3f),
      );
    if (result.length > QR_BYTE_LIMIT) throw Error("1 bis 1200 Bytes Text eingeben.");
  }
  return Uint8Array.from(result);
}

/** Same pinned ZXing writer and UTF-8 QR settings as Web, on-device. */
export function nativeQrMatrix(text) {
  const bytes = qrUtf8(text);
  // ZXing's old fallback does not return UTF-8 bytes when TextEncoder is missing.
  // Limit the synchronous hook to this exact operation, restoring it even on failure.
  const had = Object.hasOwn(ZXingStringEncoding, "customEncoder");
  const previous = ZXingStringEncoding.customEncoder;
  ZXingStringEncoding.customEncoder = (value, charset) => {
    if (value !== text || charset !== "UTF-8")
      throw Error("QR-Zeichensatz wird nicht unterstützt.");
    return bytes;
  };
  try {
    const matrix = new QRCodeWriter().encode(
      text,
      BarcodeFormat.QR_CODE,
      1,
      1,
      new Map([[EncodeHintType.CHARACTER_SET, "UTF-8"]]),
    );
    const size = matrix.getWidth();
    if (size !== matrix.getHeight() || !Number.isInteger(size) || size < 29 || size > 185)
      throw Error("QR-Code konnte nicht erstellt werden.");
    return matrix;
  } finally {
    if (had) ZXingStringEncoding.customEncoder = previous;
    else delete ZXingStringEncoding.customEncoder;
  }
}

/** Render horizontal runs instead of thousands of individual native SVG views. */
export function nativeQrPath(matrix) {
  const size = matrix.getWidth();
  if (!Number.isInteger(size) || size < 29 || size > 185 || matrix.getHeight() !== size)
    throw Error("Ungültiger QR-Code.");
  const path = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size;) {
      if (!matrix.get(x, y)) {
        x++;
        continue;
      }
      const start = x;
      while (x < size && matrix.get(x, y)) x++;
      const width = x - start;
      path.push(`M${start} ${y}h${width}v1h-${width}z`);
    }
  }
  if (!path.length) throw Error("Leerer QR-Code.");
  return { size, path: path.join("") };
}
