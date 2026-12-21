const MESSAGE = "alo:neonhain:photo-export:v1";
const PNG_PREFIX = "data:image/png;base64,";
const MAX_ENCODED = 820_000;
const MAGIC = [137, 80, 78, 71, 13, 10, 26, 10];

export function readNeonhainPhoto(event: MessageEvent, source: Window | null): Uint8Array | null {
  if (!source || event.source !== source || event.origin !== "null") return null;
  const data: unknown = event.data;
  if (!data || typeof data !== "object" || !("type" in data) || data.type !== MESSAGE) return null;
  if (!("png" in data) || typeof data.png !== "string" || !data.png.startsWith(PNG_PREFIX))
    return null;
  const encoded = data.png.slice(PNG_PREFIX.length);
  if (encoded.length < 44 || encoded.length > MAX_ENCODED || !/^[a-z0-9+/]+={0,2}$/i.test(encoded))
    return null;
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
  if (bytes.length < 45 || !MAGIC.every((n, i) => bytes[i] === n)) return null;
  const header = new DataView(bytes.buffer);
  if (header.getUint32(8) !== 13 || header.getUint32(12) !== 0x49484452) return null;
  const w = header.getUint32(16);
  const h = header.getUint32(20);
  if (w < 1 || h < 1 || w > 480 || h > 480) return null;
  return bytes;
}
