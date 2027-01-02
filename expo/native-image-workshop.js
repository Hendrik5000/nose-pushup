import { cropOutput } from "./native-image-crop.js";
const uuid = (id) =>
  typeof id === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
const dimensions = (v) =>
  v &&
  Number.isInteger(v.width) &&
  Number.isInteger(v.height) &&
  v.width >= 1 &&
  v.height >= 1 &&
  v.width <= 2048 &&
  v.height <= 2048;
export function validImagePreview(value) {
  return (
    dimensions(value) &&
    Object.keys(value).length === 3 &&
    typeof value.preview === "string" &&
    value.preview.length >= 64 &&
    value.preview.startsWith("/9j/") &&
    value.preview.length <= 699052 &&
    value.preview.length % 4 === 0 &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(value.preview)
  );
}
export function imageTarget(width, height, longest) {
  if (
    !dimensions({ width, height }) ||
    !Number.isInteger(longest) ||
    longest < 1 ||
    longest > Math.max(width, height)
  )
    return null;
  const factor = longest / Math.max(width, height);
  return {
    width: Math.max(1, Math.round(width * factor)),
    height: Math.max(1, Math.round(height * factor)),
  };
}
export function parseLongest(value, max) {
  return typeof value === "string" &&
    /^\d{1,4}$/.test(value.trim()) &&
    Number(value) >= 1 &&
    Number(value) <= max
    ? Number(value)
    : null;
}
export function createImageWorkshop(bridge, token, current) {
  const hasBridge = ["armImage", "disarmImage", "pickImage", "exportImage"].every(
    (name) => typeof bridge?.[name] === "function",
  );
  let closed = false,
    ready = false,
    busy = false,
    image = null;
  const live = () => !closed && current();
  async function arm() {
    if (!hasBridge || !uuid(token) || !live()) return false;
    try {
      const armed = await bridge.armImage(token);
      if (!live()) {
        await Promise.resolve(bridge.disarmImage(token)).catch(() => {});
        return false;
      }
      ready = armed === true;
      return ready;
    } catch {
      return false;
    }
  }
  async function select() {
    if (!live() || !ready || busy) return { status: "unavailable" };
    busy = true;
    try {
      const picked = await bridge.pickImage(token);
      if (!live()) return { status: "stale" };
      if (picked === null) return { status: "cancelled" };
      if (!validImagePreview(picked)) {
        image = null;
        return { status: "failed", reset: true };
      }
      image = Object.freeze({ ...picked });
      return { status: "ready", image };
    } catch {
      return { status: live() ? "failed" : "stale" };
    } finally {
      busy = false;
    }
  }
  async function exportFile(target, format, crop = null) {
    if (!live() || !ready || busy || !image || !["jpeg", "png", "webp"].includes(format))
      return { status: "unavailable" };
    const expected =
      crop === null
        ? imageTarget(image.width, image.height, target)
        : cropOutput(image, crop, target);
    if (crop !== null && typeof bridge.exportCropImage !== "function")
      return { status: "unavailable" };
    if (!expected) return { status: "invalid" };
    busy = true;
    try {
      const result =
        crop === null
          ? await bridge.exportImage(token, target, format)
          : await bridge.exportCropImage(token, ...crop, target, format);
      if (!live()) return { status: "stale" };
      if (result === null) return { status: "cancelled" };
      return dimensions(result) &&
        Object.keys(result).length === 3 &&
        result.format === format &&
        result.width === expected.width &&
        result.height === expected.height
        ? { status: "ready", size: expected, format }
        : { status: "failed" };
    } catch {
      return { status: live() ? "failed" : "stale" };
    } finally {
      busy = false;
    }
  }
  async function close() {
    if (closed) return;
    closed = true;
    image = null;
    if (hasBridge && uuid(token))
      try {
        await bridge.disarmImage(token);
      } catch {}
  }
  return { arm, select, exportFile, close };
}
