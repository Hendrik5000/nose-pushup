import { cropTo } from "./studio-crop.ts";
export const IMAGE_SHAPES = Object.freeze([
  ["Ganzes Bild", 0],
  ["Quadrat", 1],
  ["Breit 16:9", 16 / 9],
  ["Hoch 9:16", 9 / 16],
]);
const dimension = (n) => Number.isInteger(n) && n >= 1 && n <= 2048;
export function validCrop(image, crop) {
  return (
    image &&
    dimension(image.width) &&
    dimension(image.height) &&
    Array.isArray(crop) &&
    crop.length === 4 &&
    crop.every(Number.isInteger) &&
    crop[0] >= 0 &&
    crop[1] >= 0 &&
    dimension(crop[2]) &&
    dimension(crop[3]) &&
    crop[0] + crop[2] <= image.width &&
    crop[1] + crop[3] <= image.height
  );
}
export function centerCrop(image, ratio) {
  if (
    !image ||
    !dimension(image.width) ||
    !dimension(image.height) ||
    !IMAGE_SHAPES.some(([, value]) => value === ratio)
  )
    return null;
  const crop = cropTo(ratio, image.width, image.height);
  return validCrop(image, crop) ? crop : null;
}
export function cropOutput(image, crop, width) {
  if (!validCrop(image, crop) || !dimension(width) || width > crop[2]) return null;
  const height = Math.max(1, Math.round((width * crop[3]) / crop[2]));
  return dimension(height) ? { width, height } : null;
}
export function parseCropField(value, min = 0) {
  if (typeof value !== "string" || !/^\d{1,4}$/.test(value.trim())) return null;
  const n = Number(value);
  return n >= min && n <= 2048 ? n : null;
}
export function cropPreviewStyle(image, crop) {
  if (!validCrop(image, crop)) return null;
  return {
    aspectRatio: crop[2] / crop[3],
    width: (image.width / crop[2]) * 100 + "%",
    height: (image.height / crop[3]) * 100 + "%",
    left: (-crop[0] / crop[2]) * 100 + "%",
    top: (-crop[1] / crop[3]) * 100 + "%",
  };
}
