import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  HybridBinarizer,
  QRCodeReader,
  MultiFormatOneDReader,
  DataMatrixReader,
  AztecCodeReader,
  PDF417Reader,
  RGBLuminanceSource,
  ZXingStringEncoding,
} from "@zxing/library";

export const CODE_IMAGE_SIDE = 1024;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const formats = new Map([
  [BarcodeFormat.QR_CODE, "QR-Code"],
  [BarcodeFormat.EAN_13, "EAN-13"],
  [BarcodeFormat.EAN_8, "EAN-8"],
  [BarcodeFormat.UPC_A, "UPC-A"],
  [BarcodeFormat.UPC_E, "UPC-E"],
  [BarcodeFormat.CODE_39, "Code 39"],
  [BarcodeFormat.CODE_93, "Code 93"],
  [BarcodeFormat.CODE_128, "Code 128"],
  [BarcodeFormat.ITF, "ITF"],
  [BarcodeFormat.DATA_MATRIX, "Data Matrix"],
  [BarcodeFormat.AZTEC, "Aztec"],
  [BarcodeFormat.PDF_417, "PDF417"],
]);

/** Exact bounded grayscale transfer; no JPEG parser, file URI or global atob is required. */
export function codeLuminance(receipt) {
  const { width, height, luminance } = receipt || {};
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    width > CODE_IMAGE_SIDE ||
    height < 1 ||
    height > CODE_IMAGE_SIDE
  )
    throw Error("Ungültige Bildgröße.");
  const length = width * height;
  const expected = Math.ceil(length / 3) * 4;
  if (typeof luminance !== "string" || luminance.length !== expected)
    throw Error("Ungültige Bilddaten.");
  const pixels = new Uint8ClampedArray(length);
  let position = 0;
  for (let i = 0; i < expected; i += 4) {
    const a = ALPHABET.indexOf(luminance[i]);
    const b = ALPHABET.indexOf(luminance[i + 1]);
    const remaining = length - position;
    const c = remaining >= 2 ? ALPHABET.indexOf(luminance[i + 2]) : 0;
    const d = remaining >= 3 ? ALPHABET.indexOf(luminance[i + 3]) : 0;
    if (
      a < 0 ||
      b < 0 ||
      c < 0 ||
      d < 0 ||
      (remaining === 1 && (luminance[i + 2] !== "=" || luminance[i + 3] !== "=" || b % 16)) ||
      (remaining === 2 && (luminance[i + 3] !== "=" || c % 4))
    )
      throw Error("Ungültige Bilddaten.");
    pixels[position++] = (a << 2) | (b >> 4);
    if (remaining >= 2) pixels[position++] = ((b & 15) << 4) | (c >> 2);
    if (remaining >= 3) pixels[position++] = ((c & 3) << 6) | d;
  }
  return { width, height, pixels };
}

function rotated({ width, height, pixels }) {
  const result = new Uint8ClampedArray(pixels.length);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) result[x * height + height - 1 - y] = pixels[y * width + x];
  return { width: height, height: width, pixels: result };
}

/** The pinned ZXing fallback treats ISO-8859-1 bytes as UTF-8. Replace only
 * during this synchronous decode, with exact restoration of the global hook. */
function decodeText(bytes, charset) {
  const name = String(charset)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (name === "UTF8") {
    let encoded = "";
    for (const byte of bytes) encoded += "%" + byte.toString(16).padStart(2, "0");
    return decodeURIComponent(encoded);
  }
  if (name === "ISO88591" || name === "USASCII" || name === "ASCII") {
    let value = "";
    for (const byte of bytes) {
      if (name !== "ISO88591" && byte > 127) throw Error("Invalid ASCII");
      value += String.fromCharCode(byte);
    }
    return value;
  }
  if (typeof TextDecoder !== "undefined")
    return new TextDecoder(charset, { fatal: true }).decode(bytes);
  throw Error("Zeichensatz nicht unterstützt.");
}

export function decodeNativeCode(receipt) {
  const raster = codeLuminance(receipt);
  const had = Object.hasOwn(ZXingStringEncoding, "customDecoder");
  const previous = ZXingStringEncoding.customDecoder;
  ZXingStringEncoding.customDecoder = decodeText;
  const hints = new Map([
    [DecodeHintType.POSSIBLE_FORMATS, [...formats.keys()]],
    [DecodeHintType.TRY_HARDER, true],
  ]);
  try {
    let image = raster;
    // ZXing's native RGB source does not support rotation. Two bounded
    // orientations cover both ordinary and sideways linear codes.
    for (let attempt = 0; attempt < 2; attempt++) {
      const source = new RGBLuminanceSource(image.pixels, image.width, image.height);
      const bitmap = new BinaryBitmap(new HybridBinarizer(source));
      // Individual reader calls avoid the pinned aggregate reader logging
      // expected format exceptions for private, undecodable pictures.
      for (const reader of [
        new QRCodeReader(),
        new MultiFormatOneDReader(hints),
        new DataMatrixReader(),
        new AztecCodeReader(),
        new PDF417Reader(),
      ]) {
        try {
          const result = reader.decode(bitmap, hints);
          const text = result.getText();
          const format = formats.get(result.getBarcodeFormat());
          if (
            !format ||
            typeof text !== "string" ||
            !text.trim() ||
            text.length > 2000 ||
            Array.from(text).some((char) => {
              const code = char.codePointAt(0);
              return code < 32 && ![9, 10, 13, 29].includes(code);
            })
          )
            return null;
          return { text, format };
        } catch {
          // A different format or orientation may still be readable.
        } finally {
          reader.reset?.();
        }
      }
      if (attempt === 0) image = rotated(raster);
    }
    return null;
  } finally {
    if (had) ZXingStringEncoding.customDecoder = previous;
    else delete ZXingStringEncoding.customDecoder;
  }
}

/** Only an explicit picker result from this exact lease can be decoded. */
export async function readNativeCodeImage({ bridge, token, current }) {
  try {
    if (!current() || !bridge || !(await bridge.armImage(token))) return { status: "unavailable" };
    if (!current()) return { status: "stale" };
    const image = await bridge.pickCodeImage(token);
    if (!current()) return { status: "stale" };
    if (!image) return { status: "cancelled" };
    const result = decodeNativeCode(image);
    if (!current()) return { status: "stale" };
    return result ? { status: "decoded", result } : { status: "not-found" };
  } catch {
    return { status: current() ? "failed" : "stale" };
  } finally {
    try {
      await bridge?.disarmImage?.(token);
    } catch {}
  }
}
